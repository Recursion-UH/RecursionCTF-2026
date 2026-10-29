#include <node_api.h>
#include <enet/enet.h>
#include <math.h>
#include <stdint.h>
#include <stdlib.h>

#define MAX_PEERS 1024

typedef struct {
    ENetHost* host;
    uint32_t generations[MAX_PEERS];
    unsigned char active[MAX_PEERS];
    int initialized;
} transport_t;

#define NAPI(call)                                                                                                     \
    do {                                                                                                               \
        if ((call) != napi_ok) {                                                                                       \
            napi_throw_error(env, NULL, "Node-API failure");                                                           \
            return NULL;                                                                                               \
        }                                                                                                              \
    } while (0)

static void release(transport_t* transport)
{
    if (transport->host)
        enet_host_destroy(transport->host);
    transport->host = NULL;
    if (transport->initialized)
        enet_deinitialize();
    transport->initialized = 0;
}

static void finalize(napi_env env, void* data, void* hint)
{
    (void)env;
    (void)hint;
    transport_t* transport = data;
    release(transport);
    free(transport);
}

static transport_t* get_transport(napi_env env, napi_value value)
{
    transport_t* transport = NULL;
    if (napi_get_value_external(env, value, (void**)&transport) != napi_ok || !transport || !transport->host) {
        napi_throw_error(env, NULL, "ENet host is closed or invalid");
        return NULL;
    }
    return transport;
}

static ENetPeer* get_peer(napi_env env, transport_t* transport, napi_value value)
{
    double number;
    if (napi_get_value_double(env, value, &number) != napi_ok || !isfinite(number) || number < MAX_PEERS ||
        number > 4398046511103.0 || floor(number) != number) {
        napi_throw_type_error(env, NULL, "invalid peer ID");
        return NULL;
    }
    uint64_t id = (uint64_t)number;
    size_t slot = id % MAX_PEERS;
    if (slot >= transport->host->peerCount || !transport->active[slot] ||
        transport->generations[slot] != id / MAX_PEERS) {
        napi_throw_error(env, NULL, "peer is disconnected or stale");
        return NULL;
    }
    return &transport->host->peers[slot];
}

static napi_value number(napi_env env, double n)
{
    napi_value value;
    NAPI(napi_create_double(env, n, &value));
    return value;
}

static int set_number(napi_env env, napi_value object, const char* name, double n)
{
    napi_value value;
    return napi_create_double(env, n, &value) == napi_ok &&
        napi_set_named_property(env, object, name, value) == napi_ok;
}

static int get_uint(napi_env env, napi_value value, uint32_t max, uint32_t* result)
{
    double number;
    if (napi_get_value_double(env, value, &number) != napi_ok || !isfinite(number) || number < 0 || number > max ||
        floor(number) != number)
        return 0;
    *result = (uint32_t)number;
    return 1;
}

static napi_value open_host(napi_env env, napi_callback_info info)
{
    size_t argc = 2;
    napi_value args[2], result;
    uint32_t port, peers;
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    if (argc != 2 || !get_uint(env, args[0], 65535, &port) || !get_uint(env, args[1], MAX_PEERS, &peers) ||
        peers == 0) {
        napi_throw_range_error(env, NULL, "invalid port or peer count");
        return NULL;
    }
    transport_t* transport = calloc(1, sizeof(*transport));
    if (!transport) {
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    if (enet_initialize() != 0) {
        free(transport);
        napi_throw_error(env, NULL, "ENet initialization failed");
        return NULL;
    }
    transport->initialized = 1;
    ENetAddress address = {ENET_HOST_ANY, (enet_uint16)port};
    transport->host = enet_host_create(&address, peers, 2, 0, 0);
    if (!transport->host) {
        release(transport);
        free(transport);
        napi_throw_error(env, NULL, "ENet host creation failed");
        return NULL;
    }
    if (napi_create_external(env, transport, finalize, NULL, &result) != napi_ok) {
        release(transport);
        free(transport);
        napi_throw_error(env, NULL, "cannot create ENet host handle");
        return NULL;
    }
    return result;
}

static napi_value close_host(napi_env env, napi_callback_info info)
{
    size_t argc = 1;
    napi_value args[1];
    transport_t* transport = NULL;
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    if (argc != 1 || napi_get_value_external(env, args[0], (void**)&transport) != napi_ok || !transport) {
        napi_throw_type_error(env, NULL, "invalid ENet host");
        return NULL;
    }
    release(transport);
    return NULL;
}

static napi_value host_port(napi_env env, napi_callback_info info)
{
    size_t argc = 1;
    napi_value args[1];
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    transport_t* transport = argc == 1 ? get_transport(env, args[0]) : NULL;
    if (!transport) {
        if (argc != 1)
            napi_throw_type_error(env, NULL, "expected host");
        return NULL;
    }
    return number(env, transport->host->address.port);
}

static napi_value service(napi_env env, napi_callback_info info)
{
    size_t argc = 1;
    napi_value args[1], result, value;
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    transport_t* transport = argc == 1 ? get_transport(env, args[0]) : NULL;
    if (!transport) {
        if (argc != 1)
            napi_throw_type_error(env, NULL, "expected host");
        return NULL;
    }
    ENetEvent event;
    int rc = enet_host_service(transport->host, &event, 0);
    if (rc < 0) {
        napi_throw_error(env, NULL, "ENet service failed");
        return NULL;
    }
    if (rc == 0) {
        NAPI(napi_get_null(env, &result));
        return result;
    }

    size_t slot = event.peer->incomingPeerID;
    if (slot >= transport->host->peerCount || slot >= MAX_PEERS) {
        if (event.type == ENET_EVENT_TYPE_RECEIVE)
            enet_packet_destroy(event.packet);
        napi_throw_error(env, NULL, "invalid ENet peer slot");
        return NULL;
    }
    if (event.type == ENET_EVENT_TYPE_CONNECT) {
        if (++transport->generations[slot] == 0) {
            enet_peer_disconnect_now(event.peer, 0);
            napi_throw_error(env, NULL, "ENet peer generation exhausted");
            return NULL;
        }
        transport->active[slot] = 1;
    }
    double peer = (double)transport->generations[slot] * MAX_PEERS + slot;
    if (napi_create_object(env, &result) != napi_ok || !set_number(env, result, "type", event.type) ||
        !set_number(env, result, "peer", peer)) {
        if (event.type == ENET_EVENT_TYPE_RECEIVE)
            enet_packet_destroy(event.packet);
        napi_throw_error(env, NULL, "cannot create ENet event");
        return NULL;
    }
    if (event.type == ENET_EVENT_TYPE_CONNECT) {
        char address[64];
        if (enet_address_get_host_ip(&event.peer->address, address, sizeof(address)) != 0 ||
            napi_create_string_utf8(env, address, NAPI_AUTO_LENGTH, &value) != napi_ok ||
            napi_set_named_property(env, result, "address", value) != napi_ok ||
            !set_number(env, result, "port", event.peer->address.port)) {
            napi_throw_error(env, NULL, "cannot read ENet peer address");
            return NULL;
        }
    }
    else if (event.type == ENET_EVENT_TYPE_RECEIVE) {
        napi_status status = napi_create_buffer_copy(env, event.packet->dataLength, event.packet->data, NULL, &value);
        enet_packet_destroy(event.packet);
        if (status != napi_ok || napi_set_named_property(env, result, "data", value) != napi_ok ||
            !set_number(env, result, "channel", event.channelID)) {
            napi_throw_error(env, NULL, "cannot copy ENet packet");
            return NULL;
        }
    }
    else if (event.type == ENET_EVENT_TYPE_DISCONNECT) {
        transport->active[slot] = 0;
    }
    return result;
}

static napi_value connect_peer(napi_env env, napi_callback_info info)
{
    size_t argc = 3, length = 0;
    napi_value args[3];
    char address[64];
    uint32_t port;
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    if (argc != 3) {
        napi_throw_type_error(env, NULL, "expected host, address, port");
        return NULL;
    }
    transport_t* transport = get_transport(env, args[0]);
    if (!transport)
        return NULL;
    if (napi_get_value_string_utf8(env, args[1], address, sizeof(address), &length) != napi_ok || length == 0 ||
        length >= sizeof(address) || !get_uint(env, args[2], 65535, &port)) {
        napi_throw_type_error(env, NULL, "invalid ENet address or port");
        return NULL;
    }
    ENetAddress target;
    if (enet_address_set_host_ip(&target, address) != 0) {
        napi_throw_range_error(env, NULL, "cannot resolve ENet address");
        return NULL;
    }
    target.port = (enet_uint16)port;
    if (!enet_host_connect(transport->host, &target, 2, 0)) {
        napi_throw_error(env, NULL, "ENet connect failed");
        return NULL;
    }
    return NULL;
}

static napi_value send_packet(napi_env env, napi_callback_info info)
{
    size_t argc = 4, length;
    napi_value args[4];
    uint32_t channel;
    void* data;
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    if (argc != 4) {
        napi_throw_type_error(env, NULL, "expected host, peer, channel, buffer");
        return NULL;
    }
    transport_t* transport = get_transport(env, args[0]);
    if (!transport)
        return NULL;
    ENetPeer* peer = get_peer(env, transport, args[1]);
    if (!peer)
        return NULL;
    if (!get_uint(env, args[2], 1, &channel) || napi_get_buffer_info(env, args[3], &data, &length) != napi_ok) {
        napi_throw_range_error(env, NULL, "invalid ENet channel or packet");
        return NULL;
    }
    ENetPacket* packet = enet_packet_create(data, length, channel == 0 ? ENET_PACKET_FLAG_RELIABLE : 0);
    if (!packet) {
        napi_throw_error(env, NULL, "ENet packet allocation failed");
        return NULL;
    }
    if (enet_peer_send(peer, (enet_uint8)channel, packet) != 0) {
        enet_packet_destroy(packet);
        napi_throw_error(env, NULL, "ENet send failed");
        return NULL;
    }
    return NULL;
}

static napi_value disconnect_peer(napi_env env, napi_callback_info info)
{
    size_t argc = 2;
    napi_value args[2];
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    if (argc != 2) {
        napi_throw_type_error(env, NULL, "expected host and peer");
        return NULL;
    }
    transport_t* transport = get_transport(env, args[0]);
    if (!transport)
        return NULL;
    ENetPeer* peer = get_peer(env, transport, args[1]);
    if (!peer)
        return NULL;
    transport->active[peer->incomingPeerID] = 0;
    enet_peer_disconnect_now(peer, 0);
    return NULL;
}

static napi_value flush(napi_env env, napi_callback_info info)
{
    size_t argc = 1;
    napi_value args[1];
    NAPI(napi_get_cb_info(env, info, &argc, args, NULL, NULL));
    transport_t* transport = argc == 1 ? get_transport(env, args[0]) : NULL;
    if (!transport) {
        if (argc != 1)
            napi_throw_type_error(env, NULL, "expected host");
        return NULL;
    }
    enet_host_flush(transport->host);
    return NULL;
}

static napi_value init(napi_env env, napi_value exports)
{
    napi_property_descriptor properties[] = {
        {"open", NULL, open_host, NULL, NULL, NULL, napi_default, NULL},
        {"close", NULL, close_host, NULL, NULL, NULL, napi_default, NULL},
        {"port", NULL, host_port, NULL, NULL, NULL, napi_default, NULL},
        {"service", NULL, service, NULL, NULL, NULL, napi_default, NULL},
        {"connect", NULL, connect_peer, NULL, NULL, NULL, napi_default, NULL},
        {"send", NULL, send_packet, NULL, NULL, NULL, napi_default, NULL},
        {"disconnect", NULL, disconnect_peer, NULL, NULL, NULL, napi_default, NULL},
        {"flush", NULL, flush, NULL, NULL, NULL, napi_default, NULL},
    };
    NAPI(napi_define_properties(env, exports, sizeof(properties) / sizeof(properties[0]), properties));
    return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
