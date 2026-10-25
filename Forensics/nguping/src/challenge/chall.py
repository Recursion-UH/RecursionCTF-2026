import hmac
import os
import signal
import sys
from collections.abc import Callable

answers = {
    'What is the SHA-256 hash of the sample?': '954ce936a22432eeeb78bee3622a6364c9c8b6d6c32391cf03c1e25032294c86',
    'The binary has only one dynamic library dependency. What is it? (format: full_path)': '/usr/lib/libSystem.B.dylib',
    'What obfuscation technique is applied to the framework path strings embedded in the binary? (format: RC4)': 'XOR',
    'What single-byte key is used to deobfuscate those strings?': '0x37',
    'What is the first decoded framework path that the malware loads at runtime?': '/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics',
    'Instead of using dlsym, the malware resolves API functions by walking a Mach-O structure. Which load command does it parse?': 'LC_SYMTAB',
    'What constant is used as the multiplication factor inside the API hash function?': '0x5BD1E995',
    'Which macOS API does the malware resolve to install its keyboard hook?': 'CGEventTapCreate',
    'What macOS system permission must the user grant for this hook to succeed?': 'Accessibility',
    'Which macOS API does the malware use to convert key events into Unicode characters?': 'CGEventKeyboardGetUnicodeString',
    'What virtual keycode triggers the encryption and exfiltration of the keystroke buffer? (Answer in hex.)': '0x24',
    'What is the maximum number of bytes the keystroke buffer can hold before wrapping? (decimal)': '1024',
    'Identify the block cipher used to encrypt captured keystrokes. (Include block/key size.)': 'Speck64/128',
    'What format string appears in the binary for transmitting encrypted blocks?': 'mAc bLk %zu: v0=0x%08x, v1=0x%08x',
    'What hardcoded string serves as the RC4 key for decrypting embedded credentials?': 'M4C0S_K3YD1S_R3PR0',
    'What is the decrypted bot token?': 'MTU2MzkxNTg3NjM4NDc2ODE4MA.GM4lXu.lz5TOnzqrMhUwb2ysDdSXcf6zd2PNXK8eZKWrk',
    'What is the malware primary functionality?': 'Keylogger',
}
normalizers: dict[str, Callable[[str], str]] = {
    'Identify the block cipher used to encrypt captured keystrokes. (Include block/key size.)': lambda x: {
        'speck 64/128': 'Speck64/128',
        'speck-64/128': 'Speck64/128',
        'speck 64-128': 'Speck64/128',
        'speck64-128': 'Speck64/128',
    }.get(x.lower().strip(), x),
}
case_insensitive_questions = [
    'What is the SHA-256 hash of the sample?',
    'What obfuscation technique is applied to the framework path strings embedded in the binary? (format: RC4)',
    'What single-byte key is used to deobfuscate those strings?',
    'What constant is used as the multiplication factor inside the API hash function?',
    'What virtual keycode triggers the encryption and exfiltration of the keystroke buffer? (Answer in hex.)',
    'What is the malware primary functionality?',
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
