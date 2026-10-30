import random
import io
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image, ImageDraw

def generate_single_trig_integral():
    """
    Generates balanced, single (non-split) definite trigonometric integrals
    with randomized positioning of sin, cos, tan, and sec.
    Evaluates cleanly to an exact integer.
    """
    variant = random.choice([1, 2, 3, 4, 5])
    
    if variant == 1:
        # (A + 2B sin(x)) cos(x) on [0, pi/2] -> u = sin(x) -> A + B
        A = random.randint(25, 90)
        B = random.randint(15, 60)
        ans = A + B
        
        trig_pos_front = random.choice([True, False])
        if trig_pos_front:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \cos(x) \left( {A} + {2*B} \sin(x) \right) \, dx"
        else:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {A} + {2*B} \sin(x) \right) \cos(x) \, dx"

    elif variant == 2:
        # (A + 2B cos(x)) sin(x) on [0, pi/2] -> u = cos(x) -> A + B
        A = random.randint(25, 90)
        B = random.randint(15, 60)
        ans = A + B
        
        trig_pos_front = random.choice([True, False])
        if trig_pos_front:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \sin(x) \left( {A} + {2*B} \cos(x) \right) \, dx"
        else:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {A} + {2*B} \cos(x) \right) \sin(x) \, dx"

    elif variant == 3:
        # (A + 2B tan(x)) sec^2(x) on [0, pi/4] -> u = tan(x) -> A + B
        A = random.randint(20, 80)
        B = random.randint(15, 50)
        ans = A + B
        
        trig_pos_front = random.choice([True, False])
        if trig_pos_front:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{4}}}} \sec^2(x) \left( {A} + {2*B} \tan(x) \right) \, dx"
        else:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{4}}}} \left( {A} + {2*B} \tan(x) \right) \sec^2(x) \, dx"

    elif variant == 4:
        # (A cos(x) + B sin(2x)) on [0, pi/2] -> A + B
        A = random.randint(30, 95)
        B = random.randint(20, 75)
        ans = A + B
        latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {A} \cos(x) + {B} \sin(2x) \right) \, dx"

    else:
        # (A sin(x) + B sin(x)cos(x)) on [0, pi] -> 2A + 0 = 2A
        A = random.randint(20, 75)
        B = random.randint(15, 60)
        ans = 2 * A
        latex = rf"\int_{{0}}^{{\pi}} \left( {A} \sin(x) + {B} \sin(x)\cos(x) \right) \, dx"

    instruction = "Evaluate the definite integral:"
    return latex, instruction, int(ans)

def generate_derivative():
    """
    Generates clean derivative evaluation problems with trigonometric and polynomial terms.
    Formatted as f(x) = expr with evaluation point in the instruction for 100% OCR clarity.
    """
    variant = random.choice([1, 2, 3, 4])
    
    if variant == 1:
        # f(x) = A sin(2x) + B cos(x) + C x -> f'(0) = 2A + C
        A = random.randint(15, 50)
        B = random.randint(10, 45)
        C = random.randint(15, 60)
        ans = 2 * A + C
        latex = rf"f(x) = {A} \cdot \sin(2x) + {B} \cdot \cos(x) + {C}x"
        instruction = "Evaluate the derivative f'(0):"

    elif variant == 2:
        # f(x) = A tan(x) + B sin(3x) + C x^2 -> f'(0) = A + 3B
        A = random.randint(20, 70)
        B = random.randint(10, 35)
        C = random.randint(10, 40)
        ans = A + 3 * B
        latex = rf"f(x) = {A} \cdot \tan(x) + {B} \cdot \sin(3x) + {C}x^2"
        instruction = "Evaluate the derivative f'(0):"

    elif variant == 3:
        # f(x) = A cos(2x) + B sin(x) + C x -> f'(0) = B + C
        A = random.randint(15, 50)
        B = random.randint(20, 80)
        C = random.randint(15, 60)
        ans = B + C
        latex = rf"f(x) = {A} \cdot \cos(2x) + {B} \cdot \sin(x) + {C}x"
        instruction = "Evaluate the derivative f'(0):"

    else:
        # f(x) = A sin(3x) + B cos(2x) + C x -> f'(0) = 3A + C
        A = random.randint(10, 35)
        B = random.randint(15, 50)
        C = random.randint(15, 60)
        ans = 3 * A + C
        latex = rf"f(x) = {A} \cdot \sin(3x) + {B} \cdot \cos(2x) + {C}x"
        instruction = "Evaluate the derivative f'(0):"

    return latex, instruction, int(ans)

def generate_limit():
    """
    Generates balanced limit problems mixing trigonometry and polynomials.
    """
    variant = random.choice([1, 2, 3, 4])
    
    if variant == 1:
        # lim_{x->0} (A sin(kx) + B tan(mx)) / x = A*k + B*m
        A = random.randint(3, 10)
        k = random.randint(2, 5)
        B = random.randint(3, 10)
        m = random.randint(2, 5)
        ans = A * k + B * m
        instruction = "Evaluate the limit as x -> 0:"
        latex = rf"\frac{{{A} \sin({k}x) + {B} \tan({m}x)}}{{x}}"

    elif variant == 2:
        # lim_{x->0} (2A (1 - cos(kx))) / x^2 = A * k^2
        A = random.randint(2, 6)
        k = random.randint(2, 4)
        ans = A * (k ** 2)
        instruction = "Evaluate the limit as x -> 0:"
        latex = rf"\frac{{{2*A} \cdot (1 - \cos({k}x))}}{{x^2}}"

    elif variant == 3:
        # lim_{x->0} (A x cos(x) + B sin(kx)) / x = A + B*k
        A = random.randint(10, 45)
        B = random.randint(3, 12)
        k = random.randint(2, 5)
        ans = A + B * k
        instruction = "Evaluate the limit as x -> 0:"
        latex = rf"\frac{{{A}x \cos(x) + {B} \sin({k}x)}}{{x}}"

    else:
        # lim_{x->0} (A tan(kx) + B x^2 + C sin(mx)) / x = A*k + C*m
        A = random.randint(4, 9)
        k = random.randint(2, 4)
        B = random.randint(5, 15)
        C = random.randint(3, 8)
        m = random.randint(2, 4)
        ans = A * k + C * m
        instruction = "Evaluate the limit as x -> 0:"
        latex = rf"\frac{{{A} \tan({k}x) + {B}x^2 + {C}\sin({m}x)}}{{x}}"

    return latex, instruction, int(ans)

def generate_function():
    """
    Generates balanced function evaluation problems mixing trigonometric
    and algebraic/polynomial expressions.
    """
    variant = random.choice([1, 2, 3, 4])
    
    if variant == 1:
        # Trig composite: g(x) = c sin(x) + d cos(x), f(x) = a x^2 + b x + e, find f(g(0))
        # g(0) = d -> f(d) = a*d^2 + b*d + e
        d = random.randint(2, 4)
        c = random.randint(3, 8)
        a = random.randint(2, 4)
        b = random.randint(2, 6)
        e = random.randint(5, 20)
        ans = a * (d**2) + b * d + e
        latex = rf"g(x) = {c}\sin(x) + {d}\cos(x), \quad f(x) = {a}x^2 + {b}x + {e}, \quad \text{{find }} f(g(0))"

    elif variant == 2:
        # Algebraic into trig composite: g(x) = a x^2 - b x + c, f(x) = d\sin(x) + e\cos(x), find g(f(0))
        # f(0) = e -> g(e) = a*e^2 - b*e + c
        e = random.randint(2, 4)
        d = random.randint(3, 8)
        a = random.randint(2, 4)
        b = random.randint(1, 4)
        c = random.randint(5, 25)
        ans = a * (e**2) - b * e + c
        latex = rf"f(x) = {d}\sin(x) + {e}\cos(x), \quad g(x) = {a}x^2 - {b}x + {c}, \quad \text{{find }} g(f(0))"

    elif variant == 3:
        # Composite with double angle: g(x) = a\cos(2x) + b\sin(x) + c, f(x) = d x^2 + e, find f(g(0))
        # g(0) = a + c -> f(a+c) = d*(a+c)^2 + e
        a = random.randint(1, 3)
        b = random.randint(2, 6)
        c = random.randint(1, 3)
        d = random.randint(2, 4)
        e = random.randint(5, 20)
        gc = a + c
        ans = d * (gc**2) + e
        latex = rf"g(x) = {a}\cos(2x) + {b}\sin(x) + {c}, \quad f(x) = {d}x^2 + {e}, \quad \text{{find }} f(g(0))"

    else:
        # Tangent composite: g(x) = a\tan(x) + b\cos(x), f(x) = c x^2 - d x + e, find f(g(0))
        # g(0) = b -> f(b) = c*b^2 - d*b + e
        b = random.randint(2, 4)
        a = random.randint(3, 7)
        c = random.randint(2, 5)
        d = random.randint(1, 4)
        e = random.randint(5, 20)
        ans = c * (b**2) - d * b + e
        latex = rf"g(x) = {a}\tan(x) + {b}\cos(x), \quad f(x) = {c}x^2 - {d}x + {e}, \quad \text{{find }} f(g(0))"

    instruction = "Evaluate the function:"
    return latex, instruction, int(ans)

def generate_poly_integral():
    """Definite integral of a cubic over non-zero bounds (needs real computation)."""
    a = random.randint(1, 5)
    b = random.randint(1, 6)
    c = random.randint(1, 8)
    d = random.randint(2, 15)
    lo = random.randint(1, 3)
    hi = lo + random.randint(1, 3)

    def F(x):
        return a * x**4 + b * x**3 + c * x**2 + d * x

    ans = F(hi) - F(lo)
    latex = rf"\int_{{{lo}}}^{{{hi}}} \left( {4*a}x^3 + {3*b}x^2 + {2*c}x + {d} \right) \, dx"
    return latex, "Evaluate the definite integral:", int(ans)


def generate_poly_derivative():
    """First or second derivative of a quartic evaluated at x = k (k != 0)."""
    a = random.randint(1, 5)
    b = random.randint(1, 6)
    c = random.randint(1, 8)
    d = random.randint(2, 15)
    k = random.randint(2, 5)
    poly = rf"{a}x^4 + {b}x^3 + {c}x^2 + {d}x"

    if random.random() < 0.5:
        ans = 4 * a * k**3 + 3 * b * k**2 + 2 * c * k + d
        latex = rf"f(x) = {poly}"
        instruction = f"Evaluate the derivative f'({k}):"
    else:
        ans = 12 * a * k**2 + 6 * b * k + 2 * c
        latex = rf"f(x) = {poly}"
        instruction = f"Evaluate the second derivative f''({k}):"
    return latex, instruction, int(ans)


def generate_rational_limit():
    """Rational limits that need factoring (limit point is not 0)."""
    if random.random() < 0.5:
        r = random.randint(8, 30)
        s = random.randint(1, 7)
        # (x^2 - (r+s)x + rs) / (x - r) = x - s  ->  r - s
        latex = rf"\frac{{x^2 - {r+s}x + {r*s}}}{{x - {r}}}"
        ans = r - s
    else:
        r = random.randint(2, 7)
        # (x^3 - r^3) / (x - r) = x^2 + rx + r^2  ->  3r^2
        latex = rf"\frac{{x^3 - {r**3}}}{{x - {r}}}"
        ans = 3 * r**2
    return latex, f"Evaluate the limit as x -> {r}:", int(ans)


def generate_composite_at_point():
    """f(g(k)) with k != 0 so the pattern 'read off two coefficients' fails."""
    a = random.randint(2, 4)
    b = random.randint(1, 5)
    c = random.randint(3, 15)
    d = random.randint(2, 5)
    e = random.randint(1, 9)
    k = random.randint(2, 6)
    gk = d * k + e
    ans = a * gk**2 + b * gk + c
    latex = rf"f(x) = {a}x^2 + {b}x + {c}, \quad g(x) = {d}x + {e}, \quad \text{{find }} f(g({k}))"
    return latex, "Evaluate the function:", int(ans)


QUESTION_GENERATORS = [
    generate_single_trig_integral,
    generate_derivative,
    generate_limit,
    generate_function,
    generate_poly_integral,
    generate_poly_derivative,
    generate_rational_limit,
    generate_composite_at_point,
]

# ---------------------------------------------------------------------------
# Twists: the base answer is transformed, so a raw "Google Lens" result is not
# enough. Each entry: (description shown in the instruction, function, kind)
# kind "int" -> answer is compared as an integer, "hex" -> compared as a string.
# ---------------------------------------------------------------------------
def _digit_sum(n):
    return sum(int(ch) for ch in str(abs(n)))


TWISTS = [
    ("the result multiplied by 7, minus 13", lambda n: str(n * 7 - 13), "int"),
    ("the digits of the result reversed", lambda n: str(int(str(abs(n))[::-1])), "int"),
    ("the result modulo 1000", lambda n: str(n % 1000), "int"),
    ("the result in hexadecimal (lowercase, no 0x prefix)", lambda n: format(n, "x"), "hex"),
    ("the result squared, plus 5", lambda n: str(n * n + 5), "int"),
    ("the sum of the digits of the result", lambda n: str(_digit_sum(n)), "int"),
]


def apply_twist(instruction, base_answer, twist_idx):
    desc, fn, kind = TWISTS[twist_idx]
    instruction = instruction.rstrip(":").rstrip()
    return f"{instruction}, then submit {desc}:", fn(int(base_answer)), kind


def generate_random_question(twist_idx=None):
    """
    Picks a random calculus generator and applies a twist.
    Returns (latex, instruction, answer_str, kind).
    """
    gen = random.choice(QUESTION_GENERATORS)
    latex, instruction, ans = gen()
    if twist_idx is None:
        twist_idx = random.randrange(len(TWISTS))
    instruction, final_answer, kind = apply_twist(instruction, ans, twist_idx)
    return latex, instruction, str(final_answer), kind

def render_equation_image(latex_expr, instruction_text):
    """
    Renders LaTeX formula and instruction text into a crisp image.
    """
    fig, ax = plt.subplots(figsize=(9.2, 2.9), dpi=130)
    
    bg_color = '#ffffff'
    fig.patch.set_facecolor(bg_color)
    ax.set_facecolor(bg_color)
    
    # Instruction text
    ax.text(0.5, 0.80, instruction_text.replace(", then submit", ",\nthen submit"), 
            fontsize=12, color='#475569', ha='center', va='center', 
            fontfamily='sans-serif', fontweight='bold')
    
    # Mathematical expression formatted with mathtext
    math_text = f"${latex_expr}$"
    ax.text(0.5, 0.30, math_text, 
            fontsize=21, color='#0f172a', ha='center', va='center', 
            math_fontfamily='cm')
    
    ax.axis('off')
    
    # Export to memory buffer
    buf = io.BytesIO()
    plt.savefig(buf, format='png', bbox_inches='tight', pad_inches=0.22, 
                facecolor=fig.get_facecolor(), edgecolor='none')
    plt.close(fig)
    buf.seek(0)
    
    # Subtle anti-scraping noise (light background noise dots)
    img = Image.open(buf).convert("RGB")
    draw = ImageDraw.Draw(img)
    w, h = img.size
    
    rng = np.random.default_rng()
    for _ in range(40):
        rx = int(rng.integers(0, w))
        ry = int(rng.integers(0, h))
        draw.point((rx, ry), fill=(230, 235, 242))
        
    out_buf = io.BytesIO()
    img.save(out_buf, format='PNG', optimize=True)
    return out_buf.getvalue()
