#pragma once
#include <array>
#include <cstddef>
#include <cstdint>
#include <span>

using Bytes = std::span<const std::uint8_t>;
using MutBytes = std::span<std::uint8_t>;
using Digest = std::array<std::uint8_t, 32>;

[[nodiscard]] constexpr std::uint32_t rd32le(const std::uint8_t* p)
{
    return static_cast<std::uint32_t>(p[0]) |
        (static_cast<std::uint32_t>(p[1]) << 8) |
        (static_cast<std::uint32_t>(p[2]) << 16) |
        (static_cast<std::uint32_t>(p[3]) << 24);
}

[[nodiscard]] constexpr std::uint16_t rd16le(const std::uint8_t* p)
{
    return static_cast<std::uint16_t>(
        static_cast<std::uint16_t>(p[0]) |
        (static_cast<std::uint16_t>(p[1]) << 8)
    );
}
