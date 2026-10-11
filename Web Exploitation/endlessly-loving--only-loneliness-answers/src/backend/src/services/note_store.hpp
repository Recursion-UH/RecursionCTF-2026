#pragma once
#include <cstdint>
#include <optional>
#include <shared_mutex>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

#include "models/note.hpp"

namespace elola {
std::vector<std::pair<std::string, std::string>> welcome_notes(std::string_view user);

class NoteStore {
public:
    NoteStore();

    Note create_note(std::string title, std::string markdown, std::string owner);
    std::optional<Note> get(std::string_view id) const;
    std::vector<Note> list_for(std::string_view owner) const;

private:
    mutable std::shared_mutex mutex_;
    std::unordered_map<std::string, Note> notes_;
    uint64_t counter_{0};
};
}
