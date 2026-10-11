#pragma once
#include <string>

#include <httplib.h>

#include "services/auth_store.hpp"
#include "services/note_store.hpp"

namespace elola {
class AuthController {
public:
    AuthController(NoteStore& notes, AuthStore& auth)
        : notes_{ notes }
        , auth_{ auth }
    {}

#if 0
    void seed_account(const std::string& username, const std::string& password, const std::string& plan);
#endif

    void handle_register(const httplib::Request& req, httplib::Response& res);
    void handle_login(const httplib::Request& req, httplib::Response& res);
    void handle_logout(const httplib::Request& req, httplib::Response& res);

private:
    NoteStore& notes_;
    AuthStore& auth_;
};
}
