#pragma once
#include <string>

namespace elola {
struct User {
    std::string salt;
    std::string hash;
    std::string plan;

    User() = default;
    User(std::string salt, std::string hash, std::string plan)
        : salt{ salt }
        , hash{ hash }
        , plan{ plan }
    {}
};
}
