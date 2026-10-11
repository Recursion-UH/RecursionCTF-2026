#pragma once
#include <optional>
#include <string>

#include <httplib.h>

#include "config.hpp"
#include "middleware/security_headers.hpp"
#include "services/auth_store.hpp"
#include "services/note_store.hpp"
#include "services/theme_store.hpp"

namespace elola {
class ViewController {
public:
    ViewController(
        NoteStore& notes,
        AuthStore& auth,
        ThemeStore& themes,
        std::string note_tpl
    )
        : notes_{ notes }
        , auth_{ auth }
        , themes_{ themes }
        , note_tpl_{ std::move(note_tpl) }
    {}

    void handle_note(const httplib::Request& req, httplib::Response& res);

private:
    std::string embed_for(const httplib::Request& req) const;

    NoteStore& notes_;
    AuthStore& auth_;
    ThemeStore& themes_;
    std::string note_tpl_;
    std::string bot_token_ = bot_token();
};
}
