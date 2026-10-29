#pragma once
#include <string>

#include <httplib.h>

#include "config.hpp"
#include "services/auth_store.hpp"
#include "services/hook_log.hpp"
#include "services/note_store.hpp"
#include "services/theme_store.hpp"

namespace elola {
class NotesController {
public:
    NotesController(NoteStore& notes, AuthStore& auth, ThemeStore& themes, HookLog& hooks)
        : notes_{ notes }
        , auth_{ auth }
        , themes_{ themes }
        , hooks_{ hooks }
    {}

    void handle_list_notes(const httplib::Request& req, httplib::Response& res);
    void handle_graph(const httplib::Request& req, httplib::Response& res);
    void handle_go(const httplib::Request& req, httplib::Response& res);
    void handle_create_note(const httplib::Request& req, httplib::Response& res);
    void handle_review(const httplib::Request& req, httplib::Response& res);

private:
    NoteStore& notes_;
    AuthStore& auth_;
    ThemeStore& themes_;
    HookLog& hooks_;
    std::string bot_url_ = bot_service_url();
};
}
