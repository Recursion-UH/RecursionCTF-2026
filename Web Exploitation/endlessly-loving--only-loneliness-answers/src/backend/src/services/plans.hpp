#pragma once
#include <string>
#include <string_view>
#include <vector>

namespace elola {
struct PlanInfo {
    std::string_view id;
    std::string_view name;
    std::string_view price;
    std::string_view blurb;
    std::vector<std::string_view> caps;
};

inline const std::vector<PlanInfo>& plans()
{
    static const std::vector<PlanInfo> kPlans = {
        {
            "free", "Free", "$0",
            "Solo notes, wikilinks, and the knowledge graph.",
            { "notes", "notebooks", "internal-links", "graph" }
        },
        {
            "plus", "Plus", "$6/mo",
            "Colour it in: accent themes and a reading-progress bar.",
            { "notes", "notebooks", "internal-links", "graph", "accent-themes", "reading-progress" }
        },
        {
            "pro", "Pro", "$10/mo",
            "Read your way: code wrapping, focus mode, brand font presets, and CSS snippets.",
            {
                "notes", "notebooks", "internal-links", "graph",
                "accent-themes", "reading-progress",
                "code-wrap", "focus-mode", "font-presets", "css-snippets"
            }
        },
        {
            "studio", "Studio", "$14/mo",
            "The full brand kit: your own font files, background art, readability review, plus embeds, scripts, and webhooks for power users.",
            {
                "notes", "notebooks", "internal-links", "graph",
                "accent-themes", "reading-progress",
                "code-wrap", "focus-mode", "font-presets", "css-snippets",
                "custom-fonts", "backgrounds", "review",
                "html-embeds", "js-snippets", "remote-webhooks"
            }
        },
    };
    return kPlans;
}

inline const PlanInfo* plan_by_id(std::string_view id)
{
    for (auto const& p : plans()) {
        if (p.id == id) {
            return &p;
        }
    }

    return nullptr;
}

inline const PlanInfo& plan_or_default(std::string_view id)
{
    if (auto p{ plan_by_id(id) }) {
        return *p;
    }

    return plans().front();
}
}
