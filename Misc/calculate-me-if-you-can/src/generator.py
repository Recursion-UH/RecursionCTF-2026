import random
import io
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image, ImageDraw

def apply_instruction_twist(base_instruction, raw_answer):
    """
    Applies dynamic instruction twists (e.g. add, subtract, multiply)
    to defeat Google Lens and prevent human pattern memorization.
    """
    twist_type = random.choice(["none", "add", "subtract", "multiply"])
    
    # Strip trailing colon if present
    clean_instr = base_instruction.rstrip(":")
    
    if twist_type == "add":
        k = random.randint(5, 25)
        new_instruction = f"{clean_instr} and add {k} to the final result:"
        return new_instruction, raw_answer + k
    elif twist_type == "subtract":
        k = random.randint(3, 20)
        new_instruction = f"{clean_instr} and subtract {k} from the final result:"
        return new_instruction, raw_answer - k
    elif twist_type == "multiply":
        m = random.choice([2, 3])
        new_instruction = f"{clean_instr} and multiply the result by {m}:"
        return new_instruction, raw_answer * m
    else:
        return f"{clean_instr}:", raw_answer

def generate_single_trig_integral():
    """
    Generates balanced, single (non-split) definite trigonometric integrals
    with randomized positioning of sin, cos, tan, and sec, and varied integration bounds.
    """
    variant = random.choice([1, 2, 3, 4, 5, 6])
    
    if variant == 1:
        # \int_{0}^{\pi/2} cos(x) (A + 3B sin^2(x)) dx = A + B
        A = random.randint(25, 90)
        B = random.randint(15, 60)
        ans = A + B
        if random.choice([True, False]):
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \cos(x) \left( {A} + {3*B} \sin^2(x) \right) \, dx"
        else:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {A} + {3*B} \sin^2(x) \right) \cos(x) \, dx"

    elif variant == 2:
        # \int_{0}^{\pi/2} sin(x) (A + 3B cos^2(x)) dx = A + B
        A = random.randint(25, 90)
        B = random.randint(15, 60)
        ans = A + B
        if random.choice([True, False]):
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \sin(x) \left( {A} + {3*B} \cos^2(x) \right) \, dx"
        else:
            latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {A} + {3*B} \cos^2(x) \right) \sin(x) \, dx"

    elif variant == 3:
        # \int_{0}^{\pi/4} (2A cos(2x) + B sec^2(x)) dx = A + B
        A = random.randint(20, 75)
        B = random.randint(15, 55)
        ans = A + B
        latex = rf"\int_{{0}}^{{\frac{{\pi}}{{4}}}} \left( {2*A} \cos(2x) + {B} \sec^2(x) \right) \, dx"

    elif variant == 4:
        # \int_{0}^{\pi/2} (2A sin(2x) + B cos(x)) dx = 2A + B
        A = random.randint(15, 50)
        B = random.randint(20, 70)
        ans = 2 * A + B
        latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {2*A} \sin(2x) + {B} \cos(x) \right) \, dx"

    elif variant == 5:
        # \int_{0}^{\pi} (A sin(x) + 3k sin(3x)) dx = 2A + 2k
        A = random.randint(15, 60)
        k = random.randint(5, 25)
        B = 3 * k
        ans = 2 * A + 2 * k
        latex = rf"\int_{{0}}^{{\pi}} \left( {A} \sin(x) + {B} \sin(3x) \right) \, dx"

    else:
        # \int_{0}^{\pi/2} (A cos(x) + B sin(2x)) dx = A + B
        A = random.randint(25, 80)
        B = random.randint(20, 70)
        ans = A + B
        latex = rf"\int_{{0}}^{{\frac{{\pi}}{{2}}}} \left( {A} \cos(x) + {B} \sin(2x) \right) \, dx"

    base_instr = "Evaluate the definite integral:"
    final_instr, final_ans = apply_instruction_twist(base_instr, ans)
    return latex, final_instr, int(final_ans)

def generate_derivative():
    """
    Generates balanced derivative evaluation problems mixing chain rule,
    product rule, and polynomial-trigonometric terms evaluated at x = 0 or x = 1.
    """
    variant = random.choice([1, 2, 3, 4, 5, 6, 7])
    
    if variant == 1:
        # d/dx ((ax + b) cos(x) + c sin(x)) at x = 0 -> a + c
        a = random.randint(15, 70)
        b = random.randint(10, 50)
        c = random.randint(15, 70)
        ans = a + c
        latex = rf"\frac{{d}}{{dx}}\left( ({a}x + {b})\cos(x) + {c}\sin(x) \right) \text{{ at }} x = 0"

    elif variant == 2:
        # d/dx ((ax + b) sin(x) + c x^2) at x = 0 -> b
        a = random.randint(15, 60)
        b = random.randint(20, 90)
        c = random.randint(10, 50)
        ans = b
        latex = rf"\frac{{d}}{{dx}}\left( ({a}x + {b})\sin(x) + {c}x^2 \right) \text{{ at }} x = 0"

    elif variant == 3:
        # d/dx (A sin(2x) + B cos(x) + C x) at x = 0 -> 2A + C
        A = random.randint(15, 45)
        B = random.randint(10, 40)
        C = random.randint(15, 55)
        ans = 2 * A + C
        latex = rf"\frac{{d}}{{dx}}\left( {A}\sin(2x) + {B}\cos(x) + {C}x \right) \text{{ at }} x = 0"

    elif variant == 4:
        # d/dx (A tan(x) + B sin(3x) + C x^2) at x = 0 -> A + 3B
        A = random.randint(20, 70)
        B = random.randint(10, 30)
        C = random.randint(10, 40)
        ans = A + 3 * B
        latex = rf"\frac{{d}}{{dx}}\left( {A}\tan(x) + {B}\sin(3x) + {C}x^2 \right) \text{{ at }} x = 0"

    elif variant == 5:
        # Evaluated at x = 1: d/dx (A x^2 cos(pi x) + B x) at x = 1 -> B - 2A
        A = random.randint(5, 18)
        B = random.randint(50, 100)
        ans = B - 2 * A
        latex = rf"\frac{{d}}{{dx}}\left( {A}x^2 \cos(\pi x) + {B}x \right) \text{{ at }} x = 1"

    elif variant == 6:
        # Evaluated at x = 1: d/dx (A x sin(pi/2 x) + B x^2) at x = 1 -> A + 2B
        A = random.randint(15, 60)
        B = random.randint(10, 45)
        ans = A + 2 * B
        latex = rf"\frac{{d}}{{dx}}\left( {A}x \sin\left(\frac{{\pi}}{{2}}x\right) + {B}x^2 \right) \text{{ at }} x = 1"

    else:
        # Chain rule power: d/dx ((A x - B)^3 + C sin(x)) at x = 0 -> 3 A B^2 + C
        A = random.randint(2, 4)
        B = random.randint(2, 5)
        C = random.randint(15, 50)
        ans = 3 * A * (B ** 2) + C
        latex = rf"\frac{{d}}{{dx}}\left( ({A}x - {B})^3 + {C}\sin(x) \right) \text{{ at }} x = 0"

    base_instr = "Evaluate the derivative:"
    final_instr, final_ans = apply_instruction_twist(base_instr, ans)
    return latex, final_instr, int(final_ans)

def generate_limit():
    """
    Generates balanced limit problems mixing trigonometry, multipliers, and polynomials.
    """
    variant = random.choice([1, 2, 3, 4, 5])
    
    if variant == 1:
        # lim_{x->0} (A sin(kx) + B tan(mx)) / (c x) = (A*k + B*m) / c
        c = random.choice([2, 3])
        k = random.choice([2, 4])
        m = random.choice([2, 4])
        A = random.randint(3, 8)
        B = random.randint(3, 8)
        # Ensure numerator is divisible by c
        num = A * k + B * m
        rem = num % c
        if rem != 0:
            B += (c - rem)
        ans = (A * k + B * m) // c
        latex = rf"\frac{{{A}\sin({k}x) + {B}\tan({m}x)}}{{{c}x}}"

    elif variant == 2:
        # lim_{x->0} (2A (1 - cos(kx))) / x^2 = A * k^2
        A = random.randint(2, 6)
        k = random.randint(2, 4)
        ans = A * (k ** 2)
        latex = rf"\frac{{{2*A} (1 - \cos({k}x))}}{{x^2}}"

    elif variant == 3:
        # lim_{x->0} (A x cos(x) + B sin(kx)) / x = A + B*k
        A = random.randint(10, 45)
        B = random.randint(3, 12)
        k = random.randint(2, 5)
        ans = A + B * k
        latex = rf"\frac{{{A}x \cos(x) + {B} \sin({k}x)}}{{x}}"

    elif variant == 4:
        # lim_{x->0} (A tan(kx) - B sin(mx)) / x = A*k - B*m
        k = random.randint(3, 5)
        m = random.randint(2, 3)
        A = random.randint(10, 20)
        B = random.randint(4, 9)
        ans = A * k - B * m
        latex = rf"\frac{{{A}\tan({k}x) - {B}\sin({m}x)}}{{x}}"

    else:
        # lim_{x->0} (A tan(kx) + B x^2 + C sin(mx)) / x = A*k + C*m
        A = random.randint(4, 9)
        k = random.randint(2, 4)
        B = random.randint(5, 15)
        C = random.randint(3, 8)
        m = random.randint(2, 4)
        ans = A * k + C * m
        latex = rf"\frac{{{A} \tan({k}x) + {B}x^2 + {C}\sin({m}x)}}{{x}}"

    base_instr = "Evaluate the limit as x -> 0:"
    final_instr, final_ans = apply_instruction_twist(base_instr, ans)
    return latex, final_instr, int(final_ans)

def generate_function():
    """
    Generates balanced function evaluation problems mixing trigonometric
    and algebraic/polynomial expressions evaluated at varied points (x = 0, x = 1, x = 2).
    """
    variant = random.choice([1, 2, 3, 4, 5, 6])
    
    if variant == 1:
        # Trig composite at x = 0: g(x) = c sin(x) + d cos(x), f(x) = a x^2 + b x + e -> f(g(0))
        d = random.randint(2, 4)
        c = random.randint(3, 8)
        a = random.randint(2, 4)
        b = random.randint(2, 6)
        e = random.randint(5, 20)
        ans = a * (d**2) + b * d + e
        latex = rf"g(x) = {c}\sin(x) + {d}\cos(x), \quad f(x) = {a}x^2 + {b}x + {e}, \quad \text{{find }} f(g(0))"

    elif variant == 2:
        # Evaluated at x = 1: g(x) = a cos(pi x) + b x, f(x) = c x^2 + d -> f(g(1))
        # g(1) = -a + b
        a = random.randint(2, 4)
        b = random.randint(5, 9)
        c = random.randint(2, 4)
        d = random.randint(5, 20)
        g1 = b - a
        ans = c * (g1 ** 2) + d
        latex = rf"g(x) = {a}\cos(\pi x) + {b}x, \quad f(x) = {c}x^2 + {d}, \quad \text{{find }} f(g(1))"

    elif variant == 3:
        # Evaluated at x = 1: g(x) = a sin(pi/2 x) + b, f(x) = c x^2 - d x + e -> f(g(1))
        # g(1) = a + b
        a = random.randint(2, 4)
        b = random.randint(1, 4)
        c = random.randint(2, 4)
        d = random.randint(1, 4)
        e = random.randint(5, 20)
        g1 = a + b
        ans = c * (g1 ** 2) - d * g1 + e
        latex = rf"g(x) = {a}\sin\left(\frac{{\pi}}{{2}}x\right) + {b}, \quad f(x) = {c}x^2 - {d}x + {e}, \quad \text{{find }} f(g(1))"

    elif variant == 4:
        # Step difference: f(x) = a x^2 + b cos(pi x) + c, evaluate f(2) - f(1) -> 3a + 2b
        a = random.randint(5, 20)
        b = random.randint(5, 25)
        c = random.randint(10, 40)
        ans = 3 * a + 2 * b
        latex = rf"f(x) = {a}x^2 + {b}\cos(\pi x) + {c}, \quad \text{{evaluate }} f(2) - f(1)"

    elif variant == 5:
        # Double angle composite at x = 0: g(x) = a cos(2x) + b sin(x) + c, f(x) = d x^2 + e -> f(g(0))
        a = random.randint(1, 3)
        b = random.randint(2, 6)
        c = random.randint(1, 3)
        d = random.randint(2, 4)
        e = random.randint(5, 20)
        gc = a + c
        ans = d * (gc**2) + e
        latex = rf"g(x) = {a}\cos(2x) + {b}\sin(x) + {c}, \quad f(x) = {d}x^2 + {e}, \quad \text{{find }} f(g(0))"

    else:
        # Tangent composite at x = 0: g(x) = a tan(x) + b cos(x), f(x) = c x^2 - d x + e -> f(g(0))
        b = random.randint(2, 4)
        a = random.randint(3, 7)
        c = random.randint(2, 5)
        d = random.randint(1, 4)
        e = random.randint(5, 20)
        ans = c * (b**2) - d * b + e
        latex = rf"g(x) = {a}\tan(x) + {b}\cos(x), \quad f(x) = {c}x^2 - {d}x + {e}, \quad \text{{find }} f(g(0))"

    base_instr = "Evaluate the function:"
    final_instr, final_ans = apply_instruction_twist(base_instr, ans)
    return latex, final_instr, int(final_ans)

QUESTION_GENERATORS = [
    generate_single_trig_integral,
    generate_derivative,
    generate_limit,
    generate_function
]

def generate_random_question():
    """Picks a random calculus topic generator (integral, derivative, limit, or function)."""
    gen = random.choice(QUESTION_GENERATORS)
    latex, instruction, ans = gen()
    return latex, instruction, int(ans)

def render_equation_image(latex_expr, instruction_text):
    """
    Renders LaTeX formula and instruction text into a crisp image.
    """
    fig, ax = plt.subplots(figsize=(9.2, 2.5), dpi=130)
    
    bg_color = '#ffffff'
    fig.patch.set_facecolor(bg_color)
    ax.set_facecolor(bg_color)
    
    # Instruction text
    ax.text(0.5, 0.78, instruction_text, 
            fontsize=12, color='#475569', ha='center', va='center', 
            fontfamily='sans-serif', fontweight='bold')
    
    # Mathematical expression formatted with mathtext
    math_text = f"${latex_expr}$"
    ax.text(0.5, 0.35, math_text, 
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
