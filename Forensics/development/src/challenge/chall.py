import hmac
import os
import signal
import sys
from collections.abc import Callable

answers = {
    'What magic string identifies the memory capture format?':
        'LiME',
    'What physical address does the LiME header report as the start of memory? (hex, 0x-prefixed)':
        '0x40000000',
    'What exact kernel version produced this dump?':
        '5.15.0-198-generic',
    'At what byte offset in disk.img does the LUKS2 header begin? (decimal)':
        '3275751424',
    'What is the UUID of the LUKS2 volume?':
        '0ff78882-8e13-4801-88e4-bed91a18894f',
    'What cipher specification does the LUKS2 header declare?':
        'aes-xts-plain64',
    'What is the SHA-256 of the recovered 64-byte LUKS master key? (lowercase hex)':
        '7b7ace68019e5317441569668aa411481188471572f888c6b5f1bfa40b029d53',
    'From which IP address did the attacker reach the Flask debugger?':
        '192.168.64.42',
    'Which Werkzeug endpoint did the attacker abuse to gain RCE as alice?':
        '/console',
    'What CVE describes the kernel LPE used to escalate to root? (format: CVE-YYYY-NNNNN)':
        'CVE-2026-31431',
    'What is the flag embedded in /root/flag.png on the decrypted volume?':
        'recursion{gg_3z_thank5_ud4h_mamp1r!}',
}

normalizers: dict[str, Callable[[str], str]] = {
    'What physical address does the LiME header report as the start of memory? (hex, 0x-prefixed)':
        lambda x: (x.strip().lower() if x.strip().lower().startswith('0x')
                   else '0x' + x.strip().lower()),
    'At what byte offset in disk.img does the LUKS2 header begin? (decimal)':
        lambda x: x.replace(',', '').replace('_', '').strip(),
    'What is the UUID of the LUKS2 volume?':
        lambda x: x.strip().lower(),
    'Which Werkzeug endpoint did the attacker abuse to gain RCE as alice?':
        lambda x: '/' + x.strip().lstrip('/').lower(),
}

case_insensitive_questions = [
    'What magic string identifies the memory capture format? (4 ASCII chars)',
    'What physical address does the LiME header report as the start of memory? (hex, 0x-prefixed)',
    'What is the SHA-256 of the recovered 64-byte LUKS master key? (lowercase hex)',
    'What CVE describes the kernel LPE used to escalate to root? (format: CVE-YYYY-NNNNN)',
    'What cipher specification does the LUKS2 header declare?',
]


def handler(signum, frame):
    print('\nTimeout!', flush=True)
    sys.exit(1)


signal.signal(signal.SIGALRM, handler)
signal.alarm(60)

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