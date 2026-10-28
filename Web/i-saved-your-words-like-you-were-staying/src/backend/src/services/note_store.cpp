#include <mutex>
#include <vector>

#include "services/note_store.hpp"
#include "config.hpp"

namespace elola {
namespace {
std::string private_markdown()
{
    return "# Release & rollback checklist\n"
        "\n"
        "Rollout begins once the freeze window closes on friday. Owners\n"
        "confirm rollback tags exist for every service before traffic\n"
        "shifts to the new build.\n"
        "\n"
        "Tag every build at its merge commit:\n"
        "\n"
        "```\n"
        "git tag release-2026.09\n"
        "git push origin --tags\n"
        "```\n"
        "\n"
        "Service owners verify the rollback image is reachable before\n"
        "the shift window opens:\n"
        "\n"
        "```\n"
        "rollback: prod-gateway@v1.4.2\n"
        "rollback: prod-api@v1.4.2\n"
        "rollback: prod-worker@v1.4.2\n"
        "```\n"
        "\n"
        "Compliance token for the signoff gate, rotated after review:\n"
        "\n"
        "```\n" +
        compliance_token() +
        "\n```\n"
        "\n"
        "Archive the signoff thread, rotate the pilot credentials, and\n"
        "publish the release notes before closing the window.\n";
}

}

std::vector<std::pair<std::string, std::string>> welcome_notes(std::string_view user)
{
    std::string u{ user };
    return {
        { "Welcome to Elola",
            "# Welcome to Elola, " + u + "\n"
            "\n"
            "This is your workspace. A few things to try:\n"
            "\n"
            "- Link notes with [[Getting started]] and [[Reading modes]].\n"
            "- Watch the graph on the right fill in as you connect ideas.\n"
            "- Save a note, then **request a readability review** to see it rendered back.\n"
            "\n"
            "```\n"
            "git tag release-2026.09\n"
            "git push origin --tags\n"
            "```\n" },
        { "Getting started",
            "# Getting started\n"
            "\n"
            "Elola keeps everything in plain markdown. Back to [[Welcome to Elola]]\n"
            "if you get lost.\n"
            "\n"
            "Plans stack: Free -> Plus -> Pro -> Studio. Switch any time from\n"
            "Settings -> Studio.\n"
            "\n"
            "- Plus adds accent themes and a reading-progress bar.\n"
            "- Pro adds code wrapping, focus mode, font presets, and CSS snippets.\n"
            "- Studio adds your own fonts, background art, readability review,\n"
            "  plus embeds, scripts, and webhooks for power users.\n"
            "\n"
            "Studio is invite-only during the pilot, so it is not on the plan\n"
            "switcher yet.\n" },
        { "Reading modes",
            "# Reading modes\n"
            "\n"
            "Reader controls live in the right rail of the workspace. Pick an\n"
            "accent, choose a typeface, and toggle progress, wrapping, and focus\n"
            "mode. See [[Getting started]] for what each plan unlocks.\n" },
    };
}

NoteStore::NoteStore()
{
    create_note("Private checklist", private_markdown(), "owner");
}

Note NoteStore::create_note(std::string title, std::string markdown, std::string owner)
{
    std::unique_lock lock{ mutex_ };
    auto id{ std::to_string(++counter_) };

    Note n{};
    n.id = id;
    n.title = std::move(title);
    n.markdown = std::move(markdown);
    n.owner = std::move(owner);
    notes_[id] = n;
    return n;
}

std::optional<Note> NoteStore::get(std::string_view id) const
{
    std::shared_lock lock{ mutex_ };
    auto it{ notes_.find(std::string{ id }) };
    if (it == notes_.end()) {
        return std::nullopt;
    }

    return it->second;
}

std::vector<Note> NoteStore::list_for(std::string_view owner) const
{
    std::shared_lock lock{ mutex_ };
    std::vector<Note> out{};
    for (auto const& [id, n] : notes_) {
        if (n.owner == owner && n.id != std::string{ kPrivateNoteId }) {
            out.push_back(n);
        }
    }

    return out;
}
}
