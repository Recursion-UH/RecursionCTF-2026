import hmac
import os
import signal
import sys
from collections.abc import Callable

answers = {
    'What email address does the victim use?': 'l4gszwsty@chat.nuvon.app',
    'What email address does the attacker use?': 'tisdzkxci@chatmail.uk',
    'What trigger value activates the malicious behavior? (Format: hex)': '7d1cdce3381f34ed49c8d0eddab0360c',
    'What AES session key does the plugin send the proxy? (Format: hex)': '6d726932a45797f18c0637a50a3104421611d9cf4d38cf46ef04a8da807fe6b8',
    'Which cipher encrypts the stager chunks?': 'AES-256-CBC',
    'Which hidden directory holds the reassembled stager?': '.DsM76',
    'What filename is the reassembled stager written as?': 'c9K1sd.bin',
    'Which bitmap resource file hides the third stage?': 'Btlj.bmp',
    'What are the hex contents of the .syncstate file? (Format: hex)': 'a57d30c606f47457ab963ec38b9b9e8a',
    'What is the name of the file the WeatherStation launcher installs itself as?': 'stationsync',
    'Which LaunchAgent label does the implant install for persistence?': 'com.apple.softwareupdate',
    'What hardware id (hwid) does the implant check in with? (Format: hex)': '290f6adccd830bae66f6f34495611cb275bcff8f88e822d52f656f2048df4a8e',
    'What was the first command the operator sent to the implant?': 'list',
    'How many task versions did the operator push to the implant?': '11',
    'What task key encrypts task 1.0.10? (Format: base64)': 'CVrNNG7aB/HSexv3uCpJwSObBnw2H9jbprMsY56kOho=',
    'Which NuGet package id does the implant publish its check-in under?': 'halcyon.telemetry.checkin',
    'What content did the attacker extract from the enc file?': 'I REALLY REALLY MISS HIM, I HOPE HE MISS ME TOO :(',
    'What encryption key protects the enc file? (Format: base64)': 'GcKYo/KjkzBVU2e9y9YpGOCmeVzlQ1DklWSQfOUVqKU=',
}
normalizers: dict[str, Callable[[str], str]] = {
    'Which bitmap resource file hides the third stage?': lambda x: {
        'weatherstation.btlj.bmp': 'btlj.bmp',
    }.get(x.lower(), x),
    'Which cipher encrypts the stager chunks?': lambda x: {
        'aes256cbc': 'aes-256-cbc',
        'aescbc': 'aes-256-cbc',
    }.get(x.lower().replace('-', '').replace(' ', ''), x),
}
case_insensitive_questions = [
    'What email address does the victim use?',
    'What email address does the attacker use?',
    'What trigger value activates the malicious behavior? (Format: hex)',
    'What AES session key does the plugin send the proxy? (Format: hex)',
    'Which cipher encrypts the stager chunks?',
    'Which hidden directory holds the reassembled stager?',
    'What filename is the reassembled stager written as?',
    'Which bitmap resource file hides the third stage?',
    'What are the hex contents of the .syncstate file? (Format: hex)',
    'What is the name of the file the WeatherStation launcher installs itself as?',
    'Which LaunchAgent label does the implant install for persistence?',
    'What hardware id (hwid) does the implant check in with? (Format: hex)',
    'What was the first command the operator sent to the implant?',
    'Which NuGet package id does the implant publish its check-in under?',
    'What content did the attacker extract from the enc file?',
]


def handler(signum, frame):
    print('\nTimeout!', flush=True)
    sys.exit(1)


signal.signal(signal.SIGALRM, handler)
signal.alarm(60)

# if not answers:
#     print('No answers provided!', flush=True)
#     sys.exit(1)

for i, (q, exp) in enumerate(answers.items(), 1):
    try:
        print(f'Q{i}: {q}', flush=True)
        ans = normalizers.get(q, lambda x: x)(input(f'A{i}: ')).strip()

        fold = str.lower if q in case_insensitive_questions else lambda x: x
        if not hmac.compare_digest(fold(ans), fold(exp)):
            print('Incorrect!')
            sys.exit(1)

        signal.alarm(60)
        print('Correct!\n', flush=True)
    except (EOFError, KeyboardInterrupt, InterruptedError):
        sys.exit(1)

signal.alarm(0)
print(os.environ.get('FLAG', 'RECURSION{REDACTED}'), flush=True)
