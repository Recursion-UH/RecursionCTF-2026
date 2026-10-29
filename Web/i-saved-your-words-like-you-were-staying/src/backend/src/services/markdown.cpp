#include "services/markdown.hpp"
#include "views/templates.hpp"

namespace elola {
namespace {
bool is_blank(std::string_view s)
{
  for (char c : s) {
      if (c != ' ' && c != '\t') return false;
  }

  return true;
}

bool is_fence(std::string_view line)
{
    return line.size() >= 3 && line.substr(0, 3) == "```";
}

std::string url_encode(std::string_view s)
{
    static const char* kHex{ "0123456789ABCDEF" };
    std::string out{};
    out.reserve(s.size());
    for (unsigned char c : s) {
        bool unreserved{ (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.' || c == '~' };
        if (unreserved) {
            out += static_cast<char>(c);
        } else {
            out += '%';
            out += kHex[c >> 4];
            out += kHex[c & 0x0F];
        }
    }

    return out;
}

// Inline spans: `code`, **bold**, *italic*, _italic_, ~~strike~~. Input is
// already html-escaped, so only these marker chars need handling. Runs before
// linkify so generated tags are never re-scanned.
std::string inline_format(std::string_view s)
{
    std::string out{};
    out.reserve(s.size());
    std::size_t i{ 0 };
    while (i < s.size()) {
        char c{ s[i] };
        // Inline code stays literal: no nested formatting, and brackets are
        // neutralized so linkify never turns [[...]] inside a span into a link.
        // ponytail: single backtick only; doubled ticks are not supported.
        if (c == '`') {
            if (auto close{ s.find('`', i + 1) }; close != std::string_view::npos) {
                out += "<code>";
                for (char rc : s.substr(i + 1, close - i - 1)) {
                    if (rc == '[') {
                        out += "&#91;";
                    } else if (rc == ']') {
                        out += "&#93;";
                    } else {
                        out += rc;
                    }
                }

                out += "</code>";
                i = close + 1;
                continue;
            }
        }

        if (c == '*' && i + 1 < s.size() && s[i + 1] == '*') {
            if (auto close{ s.find("**", i + 2) }; close != std::string_view::npos) {
                out += "<strong>";
                out += inline_format(s.substr(i + 2, close - i - 2));
                out += "</strong>";
                i = close + 2;
                continue;
            }
        }
        if (c == '~' && i + 1 < s.size() && s[i + 1] == '~') {
            if (auto close{ s.find("~~", i + 2) }; close != std::string_view::npos) {
                out += "<del>";
                out += inline_format(s.substr(i + 2, close - i - 2));
                out += "</del>";
                i = close + 2;
                continue;
            }
        }
        if (c == '*' || c == '_') {
            if (auto close{ s.find(c, i + 1) }; close != std::string_view::npos) {
                out += "<em>";
                out += inline_format(s.substr(i + 1, close - i - 1));
                out += "</em>";
                i = close + 1;
                continue;
            }
        }
        out += c;
        ++i;
    }

    return out;
}

// Renders [[Title]] as a real link. /go resolves the title to a note id for the
// signed-in reader, so rendering itself stays store-free.
std::string linkify_wikilinks(std::string_view escaped)
{
    std::string out{};
    out.reserve(escaped.size());
    std::size_t i{ 0 };
    while (i < escaped.size()) {
        auto open{ escaped.find("[[", i) };
        if (open == std::string_view::npos) {
            out += escaped.substr(i);
            break;
        }

        auto close{ escaped.find("]]", open + 2) };
        if (close == std::string_view::npos || close == open + 2) {
            out += escaped.substr(i);
            break;
        }

        // Never span a line break: para uses <br> as separator.
        auto br{ escaped.find("<br>", open + 2) };
        if (br != std::string_view::npos && br < close) {
            out += escaped.substr(i, open + 2 - i);
            i = open + 2;
            continue;
        }

        out += escaped.substr(i, open - i);
        auto target{ escaped.substr(open + 2, close - open - 2) };
        out += "<a class=\"wikilink\" data-note-link=\"";
        out += target;
        out += "\" href=\"/go?title=";
        out += url_encode(target);
        out += "\">";
        out += target;
        out += "</a>";
        i = close + 2;
    }

    return out;
}

bool collect_links_line(std::string_view line, std::vector<std::string>& out)
{
    std::size_t i{ 0 };
    bool found{ false };
    bool in_code{ false };
    while (i < line.size()) {
        char c{ line[i] };
        // Backtick spans are literal; ignore [[...]] inside them.
        if (c == '`') {
            in_code = !in_code;
            ++i;
            continue;
        }

        if (!in_code && c == '[' && i + 1 < line.size() && line[i + 1] == '[') {
            auto close{ line.find("]]", i + 2) };
            if (close == std::string_view::npos) break;
            if (close > i + 2) {
                out.emplace_back(line.substr(i + 2, close - i - 2));
                found = true;
            }

            i = close + 2;
            continue;
        }

        ++i;
    }

    return found;
}
}

std::string render_markdown(std::string_view md)
{
    std::string out{ "<div class=\"markdown-body\">" };
    std::string para{};  // escaped, <br>-joined
    std::string quote{}; // escaped, <br>-joined blockquote body
    std::string code{};  // escaped, \n-joined (single text node)
    bool in_code{ false };

    auto flush_para{ [&] {
        if (!para.empty()) {
            // # / ## / ### headings, else a paragraph.
            std::size_t hashes{ 0 };
            while (hashes < para.size() && para[hashes] == '#') {
                ++hashes;
            }

            bool single_line{ para.find("<br>") == std::string::npos };
            if (
                single_line && hashes >= 1 && hashes <= 3 && hashes < para.size() &&
                para[hashes] == ' '
            ) {
                std::string tag = "h" + std::to_string(hashes + 1);
                out += "<" + tag + ">"
                    + linkify_wikilinks(inline_format(para.substr(hashes + 1)))
                    + "</" + tag + ">";
            } else {
                out += "<p>" + linkify_wikilinks(inline_format(para)) + "</p>";
            }

            para.clear();
        }
    } };

    auto flush_quote{ [&] {
        if (!quote.empty()) {
            out += "<blockquote>" + linkify_wikilinks(inline_format(quote))
                + "</blockquote>";
            quote.clear();
        }
    } };

    auto flush_code{ [&] {
        out += "<pre><code>" + code + "</code></pre>";
        code.clear();
    } };

    std::size_t pos{ 0 };
    auto next_line{ [&]() -> std::string_view {
        if (pos > md.size()) {
            return {};
        }

        std::size_t end{ md.find('\n', pos) };
        if (end == std::string_view::npos) {
            end = md.size();
        }

        std::string_view line{ md.substr(pos, end - pos) };
        pos = end + 1;

        if (!line.empty() && line.back() == '\r') {
            line.remove_suffix(1);
        }

        return line;
    } };

    while (pos <= md.size()) {
        std::string_view line{ next_line() };
        if (is_fence(line)) {
            if (in_code) {
                flush_code();
                in_code = false;
            } else {
                flush_para();
                flush_quote();
                in_code = true;
            }

            continue;
        }

        if (in_code) {
            if (!code.empty()) code += "\n";
            code += html_escape(line);
        } else if (is_blank(line)) {
            flush_para();
            flush_quote();
        } else if (!line.empty() && line.front() == '>') {
            flush_para();
            std::string_view quoted{ line.substr(1) };
            if (!quoted.empty() && quoted.front() == ' ') {
                quoted.remove_prefix(1);
            }

            if (!quote.empty()) {
                quote += "<br>";
            }

            quote += html_escape(quoted);
        } else {
            flush_quote();
            if (!para.empty()) {
                para += "<br>";
            }

            para += html_escape(line);
        }
    }

    if (in_code) {
        flush_code();
    } else {
        flush_para();
        flush_quote();
    }

    out += "</div>";
    return out;
}

std::vector<std::string> note_links(std::string_view md)
{
    std::vector<std::string> out{};
    bool in_code{ false };
    std::size_t pos{ 0 };
    while (pos <= md.size()) {
        std::size_t end{ md.find('\n', pos) };
        if (end == std::string_view::npos) end = md.size();
        std::string_view line{ md.substr(pos, end - pos) };
        pos = end + 1;
        if (!line.empty() && line.back() == '\r') line.remove_suffix(1);
        if (is_fence(line)) {
            in_code = !in_code;
            continue;
        }
        if (!in_code) collect_links_line(line, out);
    }

    return out;
}
}
