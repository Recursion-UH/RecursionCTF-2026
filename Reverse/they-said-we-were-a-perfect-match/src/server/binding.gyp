{
  "targets": [
    {
      "target_name": "enet",
      "type": "static_library",
      "include_dirs": ["../lib/enet/include"],
      "sources": [
        "../lib/enet/callbacks.c", "../lib/enet/compress.c", "../lib/enet/host.c",
        "../lib/enet/list.c", "../lib/enet/packet.c", "../lib/enet/peer.c",
        "../lib/enet/protocol.c", "../lib/enet/unix.c", "../lib/enet/win32.c"
      ],
      "conditions": [
        ["OS != 'win'", {
          "defines": ["HAS_FCNTL=1", "HAS_POLL=1", "HAS_GETADDRINFO=1", "HAS_GETNAMEINFO=1", "HAS_INET_PTON=1", "HAS_INET_NTOP=1", "HAS_OFFSETOF=1", "HAS_MSGHDR_FLAGS=1", "HAS_SOCKLEN_T=1", "_GNU_SOURCE"]
        }],
        ["OS == 'win'", { "libraries": ["ws2_32.lib", "winmm.lib"] }]
      ]
    },
    {
      "target_name": "enet_addon",
      "sources": ["native/enet.c"],
      "include_dirs": ["../lib/enet/include"],
      "dependencies": ["enet"],
      "conditions": [["OS == 'win'", { "libraries": ["ws2_32.lib", "winmm.lib"] }]]
    }
  ]
}
