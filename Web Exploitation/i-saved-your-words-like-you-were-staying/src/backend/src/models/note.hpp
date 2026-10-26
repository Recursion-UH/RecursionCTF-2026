#pragma once
#include <string>

namespace elola {
struct Note {
    std::string id;
    std::string title;
    std::string markdown;
    std::string owner;

    Note() = default;
    Note(const std::string& id, const std::string& title, const std::string& markdown, const std::string& owner)
        : id{ id }
        , title{ title }
        , markdown{ markdown }
        , owner{ owner }
    {}
};
}
