"""A private copy of the booking system for the journeys: the sealed `appointment-system`, this practice's own settings and a
throwaway, disconnected PostgreSQL in a container. Every key is made up at start, nothing is sent to anybody, and what this
program started is removed when it stops.

    python system.py --port 4521 --name clinic-journeys-4521

The website sees only `/api/…`. `/clinic/…` is what the clinic does from its own side (close a day, move or cancel a visit,
switch booking off) and what a patient's own inbox would hold (the code, the private link); the tests call it directly."""
import argparse
from copy import deepcopy
from datetime import datetime, timedelta
import hashlib
import json
import os
from pathlib import Path
import secrets
import signal
import sys
from uuid import uuid4
from zoneinfo import ZoneInfo

sys.dont_write_bytecode = True
SITE = Path(__file__).resolve().parents[3]
PACKAGE = SITE / 'appointment-system'
sys.path[:0] = [str(PACKAGE), str(PACKAGE / 'engine')]
INDIA = ZoneInfo('Asia/Kolkata')


def settings_file(name):
    return json.loads((SITE / 'appointment-settings' / name).read_text())


# The practice's own installation and settings. Importing the package's `tests` would configure its invented practice, so that
# one call is held back while its fixtures load.
import appointment_system.configuration as configuration  # noqa: E402

configure = configuration.configure
configuration.configure = lambda *_: None
from tests.fixtures import installation as invented  # noqa: E402

configuration.configure = configure
DECLARED = invented()
DECLARED.update({key: value for key, value in settings_file('project.json').items() if key in ('installation_id', 'project_id', 'label', 'environment', 'origin')})
DECLARED['database_targets']['web']['role'] = 'appointment_system_web'
SETTINGS = settings_file('business-settings.json')
PROFILES = settings_file('provider-profiles.json')
configure(deepcopy(DECLARED), deepcopy(SETTINGS))

from appointment_system.application import create_application  # noqa: E402
from appointment_system.booking_link import keys_from_environment  # noqa: E402
from appointment_system.keys import encode  # noqa: E402
from appointment_system.message_mode import MODE_VALUE, PRACTICE_VALUE, message_mode  # noqa: E402
from appointment_system.phone_code import DIGEST_KEYS, VALUES_KEYS, PhoneCodeSecrets, open_values  # noqa: E402
from appointment_system.secret_configuration import booking_settings  # noqa: E402
from appointment_system.serialization import canonical  # noqa: E402
from appointment_system.turnstile import VERIFIED  # noqa: E402
from tests import owed_message_pack as messages  # noqa: E402
from tests.plug_fixtures import install, lease  # noqa: E402
from tests.sql_settings_v3 import SettingsV3Fixture  # noqa: E402
from tests.sql_store import IsolatedStore  # noqa: E402
from tools.checks import sql_target  # noqa: E402
from tools.checks.sql_target import SQLTarget, literal  # noqa: E402

DOCTORS = [provider['id'] for provider in SETTINGS['providers']]


def made_up_keys():
    """One ring of random keys for each purpose, as the host would hold them."""
    names = {'BOOKING_RECEIPT_KEYS': 'receipt', 'BOOKING_CONTEXT_KEYS': 'context', 'BOOKING_RISK_KEYS': 'risk',
             DIGEST_KEYS: 'phone-code-digest', VALUES_KEYS: 'message-values-encryption', 'BOOKING_BOOKING_LINK_KEYS': 'booking-link'}
    return {name: canonical({'version': 1, 'installation_id': DECLARED['installation_id'], 'environment': DECLARED['environment'],
                             'purpose': purpose, 'active': 'current', 'keys': {'current': encode(secrets.token_bytes(32))}})
            for name, purpose in names.items()} | {
        # nothing runs that could send; the mode only has to be a complete one for a code to be made at all
        MODE_VALUE: 'practice', PRACTICE_VALUE: json.dumps({'phones': ['+919839010000'], 'emails': ['desk@example.com']})}


def message_words():
    """Plain words for every message, the "My booking" code among them. The package's own invented words come in English and
    Hindi; Hinglish takes the English ones, because only the code and where it goes matter here."""
    pack = messages.build()
    pack['kinds'].append({'id': 'lookupCode', 'to': 'visitor', 'channels': ['email'], 'grid': 'security', 'states': []})
    for language in pack['languages']:
        keys, found = messages._email('lookupCode', language, '{code} opens your bookings.', reply='none')
        pack['templates'].update(found)
        pack['index']['lookupCode|email|' + language + '|-'] = keys

    def hinglish(name):
        return name.replace('.en.', '.hi-Latn.').replace('|en|', '|hi-Latn|') if isinstance(name, str) else name

    def add(value):
        if not isinstance(value, dict):
            return
        for key in list(value):
            add(value[key])
            if key == 'en':
                value['hi-Latn'] = deepcopy(value['en'])
            elif hinglish(key) != key:
                copy = [hinglish(k) for k in value[key]] if isinstance(value[key], list) else deepcopy(value[key])
                if isinstance(copy, dict) and copy.get('language') == 'en':
                    copy['language'] = 'hi-Latn'
                value[hinglish(key)] = copy
    add(pack)
    pack['languages'].append('hi-Latn')
    pack['site'] = DECLARED['origin']
    return messages.redigest(pack)


class Switch:
    """The published "booking is on" of the control room, read with every request."""
    def __init__(self, db):
        self.on, self.epoch = True, db.scalar('SELECT activation_epoch FROM appointment_system.control_product_state;')

    async def read(self):
        return {'enabled': self.on, 'activation_epoch': self.epoch}


class PersonCheck:
    """The website's own "is this a person" pass: the browser side is played by the test, so every token is good."""
    def verify(self, token, action, idempotency_key=None):
        return VERIFIED


class Clinic:
    """What happens on the clinic's side of the desk."""

    def __init__(self, db, keys):
        self.db, self.switch = db, Switch(db)
        self.codes = PhoneCodeSecrets.from_environment(keys)
        self.links = keys_from_environment(keys, booking_settings(keys), self.codes)
        db.scalar("SELECT appointment_system.provision_login('abs_company','company');")
        self.desk = lease(db, role='client_owner')
        # before its start, a visit is cancelled only by the installation's own master
        self.master = lease(db, role='master')
        self.begin({})

    def rows(self, statement):
        return self.db.value(statement)

    def begin(self, wanted):
        """An empty book: no visits, no days off, no counted tries; booking on; email and video as this journey needs them."""
        self.db.sql('TRUNCATE appointment_system.checkout_contexts,appointment_system.request_limits,appointment_system.resource_closure_actions,'
                    'appointment_system.staff_calendar_actions,appointment_system.phone_code_challenges,appointment_system.phone_code_grants,'
                    'appointment_system.phone_code_actions,appointment_system.message_jobs,appointment_system.google_resources,'
                    'appointment_system.google_resource_grants CASCADE;DELETE FROM appointment_system.slot_claims;'
                    'DELETE FROM appointment_system.message_connections;DELETE FROM appointment_system.mail_connection;')
        document = deepcopy(SETTINGS)
        document.setdefault('booking_verification', {})['sms'] = bool(wanted.get('phoneCode'))
        SettingsV3Fixture.use(self, document)
        fixture = SettingsV3Fixture.__new__(SettingsV3Fixture)
        fixture.db = self.db
        for doctor in DOCTORS:
            fixture.fill(doctor, PROFILES[doctor])
            if wanted.get('video'):
                fixture.calendar(doctor)
        if wanted.get('email') or wanted.get('video'):
            mail = {'account_id': 'journeys', 'active_key_id': 'k1', 'retained_keys': ['k1'], 'legacy_identities': []}
            self.db.scalar('SELECT appointment_system.configure_mail_connection(' + literal(mail) + '::jsonb,100,1000);')
        if wanted.get('phoneCode'):
            self.db.scalar("SELECT appointment_system.configure_message_connection('sms','ready','practice',NULL);")
        self.open({'open': True})
        self.db.sql('SELECT appointment_system.refresh_public_read();')
        return {'ok': True}

    def open(self, wanted):
        on = bool(wanted['open'])
        self.db.sql('UPDATE appointment_system.control_product_state SET enabled=' + literal(on) + ',requested_enabled=' + literal(on) + ';')
        self.switch.on = on
        return {'open': on}

    def act(self, desk, name, done, *values):
        session, _, client, place = desk
        answer = self.db.value('SELECT appointment_system.' + name + '(' + ','.join(literal(v) for v in (session, client, place, *values)) + ');',
                               role='abs_company')
        if answer.get('code') != done:
            raise ValueError(f'{name}: {answer}')
        return answer

    def leave(self, wanted):
        """Whole days on which a doctor is away, told on the website: from today + `from` to today + `to`, both included."""
        today = datetime.now(INDIA).replace(hour=0, minute=0, second=0, microsecond=0)
        first, after = today + timedelta(days=wanted['from']), today + timedelta(days=wanted['to'] + 1)
        return self.act(self.desk, 'studio_calendar_close_resource', 'closed', str(uuid4()), 'On leave', first.isoformat(), after.isoformat(), wanted['doctor'],
                        {'kind': 'away'})

    def visit(self, wanted):
        """Everything the booking system keeps of one visit, by its number."""
        number = ''.join(c for c in wanted['number'] if c.isdigit())
        return self.db.value('SELECT to_jsonb(b)||jsonb_build_object(\'claim\',(SELECT c.id FROM appointment_system.slot_claims c WHERE c.booking_id=b.id '
                             'AND c.released_at IS NULL)) FROM appointment_system.bookings b WHERE b.booking_number=' + literal(number) + ';')

    def cancel(self, wanted):
        visit = self.visit(wanted)
        return self.act(self.master, 'studio_appointment_cancel', 'cancelled', str(uuid4()), visit['claim'], visit['revision'], 'The patient called')

    def move(self, wanted):
        visit = self.visit(wanted)
        return self.act(self.desk, 'studio_appointment_reschedule', 'rescheduled', str(uuid4()), visit['claim'], visit['revision'], 'The patient called', wanted['to'])

    def link(self, wanted):
        """The key in the private link of this visit's confirmation."""
        visit = self.visit(wanted)
        return {'key': self.links.token(visit['id'], visit['link_epoch'])}

    def code(self, wanted):
        """The six digits of the last code message, and where it would go: what the patient reads."""
        job = self.db.value("SELECT to_jsonb(j) FROM appointment_system.message_jobs j WHERE kind IN ('code','lookupCode') ORDER BY created_at DESC LIMIT 1;")
        return {**open_values(self.codes, job), 'channel': job['channel']}

    def codeAge(self, wanted):
        """Time passes for the last code: so many seconds since it was sent."""
        by = "make_interval(secs=>" + str(int(wanted['seconds'])) + ')'
        self.db.sql('UPDATE appointment_system.phone_code_challenges SET created_at=created_at-' + by + ',last_code_at=last_code_at-' + by +
                    ',expires_at=expires_at-' + by + ' WHERE id=(SELECT id FROM appointment_system.phone_code_challenges ORDER BY created_at DESC LIMIT 1);')
        return {'ok': True}

    def count(self, wanted):
        return {'visits': self.db.value("SELECT count(*) FROM appointment_system.bookings WHERE state='confirmed';")}

    ACTIONS = ('begin', 'open', 'leave', 'visit', 'cancel', 'move', 'link', 'code', 'codeAge', 'count')


def create_tables(db):
    """Every migration in one go, recorded as the package records them; one by one they take four times as long."""
    files = sorted((PACKAGE / 'engine/appointment_system/migrations').glob('[0-9][0-9][0-9]_*.sql'))
    db.sql('\n'.join('BEGIN;\n' + file.read_text() + '\nINSERT INTO appointment_system.schema_migrations(version,sha256) VALUES (' +
                     literal(file.name) + ',' + literal(hashlib.sha256(file.read_bytes()).hexdigest()) + ');\nCOMMIT;' for file in files))


def serve(db, port):
    import uvicorn
    from starlette.concurrency import run_in_threadpool
    from starlette.requests import Request
    from starlette.responses import JSONResponse
    keys = made_up_keys()
    clinic = Clinic(db, keys)
    website = create_application(IsolatedStore(db, 'appointment_system_web'), booking_settings(keys), projection_reader=clinic.switch,
                                 turnstile=PersonCheck(), verified_client_address=lambda _: '127.0.0.1', phone_code_keys=clinic.codes,
                                 booking_link_keys=clinic.links, message_mode=message_mode(keys))

    async def both(scope, receive, send):
        path = scope.get('path', '')
        if not path.startswith('/clinic/'):
            return await website(scope, receive, send)
        action = path.removeprefix('/clinic/')
        try:
            body = json.loads(await Request(scope, receive).body() or b'{}')
            answer = JSONResponse(await run_in_threadpool(getattr(clinic, action), body)) if action in Clinic.ACTIONS else JSONResponse({}, 404)
        except Exception as error:  # the test prints it
            answer = JSONResponse({'error': repr(error)[:1500]}, 500)
        return await answer(scope, receive, send)

    print('ready', flush=True)
    uvicorn.run(both, host='127.0.0.1', port=port, log_level='warning')


def main():
    options = argparse.ArgumentParser()
    options.add_argument('--port', type=int, required=True)
    options.add_argument('--name', required=True)
    options = options.parse_args()
    # the package names its own containers one by one; this one is ours, made the same way from the same pinned image
    sql_target.IMAGES[options.name] = sql_target.PG16
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    db = SQLTarget(options.name)
    try:
        db.start(reset=True)
        create_tables(db)
        install(db, deepcopy(DECLARED), deepcopy(SETTINGS))
        db.scalar("SELECT appointment_system.provision_login('appointment_system_web','web');")
        db.value('SELECT appointment_system.configure_message_pack(' + literal(message_words()) + "::jsonb,'Journeys');")
        serve(db, options.port)
    finally:
        db.stop()
        Path('/tmp', options.name + '-proof.lock').unlink(missing_ok=True)


if __name__ == '__main__':
    main()
