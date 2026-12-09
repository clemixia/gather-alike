import Foundation

struct CallStart: Decodable {
    struct IceServer: Decodable {
        let urls: [String]
        let username: String?
        let credential: String?

        private enum CodingKeys: CodingKey { case urls, username, credential }

        init(from decoder: Decoder) throws {
            let values = try decoder.container(keyedBy: CodingKeys.self)
            if let list = try? values.decode([String].self, forKey: .urls) {
                urls = list
            } else {
                urls = [try values.decode(String.self, forKey: .urls)]
            }
            username = try values.decodeIfPresent(String.self, forKey: .username)
            credential = try values.decodeIfPresent(String.self, forKey: .credential)
        }
    }

    let id: String
    let remoteId: String
    let coupleId: String
    let userId: String
    let partnerId: String
    let polite: Bool
    let mic: Bool
    let iceServers: [IceServer]
    let supabaseUrl: URL
    let supabaseKey: String
    let accessToken: String
}

@MainActor
final class CallSignaling {
    private let settings: CallStart
    private let url: URL
    private var token: String
    private var socket: URLSessionWebSocketTask?
    private var pendingOpen: Task<Void, Never>?
    private var heartbeat: Task<Void, Never>?
    private var reference = 0
    private var joinReference = ""
    private var joined = false
    private var stopped = false

    var onJoin: (() -> Void)?
    var onSignal: (([String: Any]) -> Void)?
    var topic: String { "realtime:call:" + settings.coupleId }

    init?(_ settings: CallStart) {
        guard settings.supabaseUrl.scheme == "https",
              var endpoint = URLComponents(url: settings.supabaseUrl, resolvingAgainstBaseURL: false),
              endpoint.host != nil, endpoint.user == nil, endpoint.password == nil else { return nil }
        endpoint.scheme = "wss"
        endpoint.path = "/realtime/v1/websocket"
        endpoint.queryItems = [.init(name: "apikey", value: settings.supabaseKey), .init(name: "vsn", value: "1.0.0")]
        guard let url = endpoint.url else { return nil }
        self.settings = settings
        self.url = url
        token = settings.accessToken
    }

    func connect() {
        guard !stopped, socket == nil else { return }
        let task = URLSession.shared.webSocketTask(with: url)
        socket = task
        task.resume()
        joinReference = String(reference + 1)
        send(topic: topic, event: "phx_join", payload: [
            "access_token": token,
            "config": ["broadcast": ["ack": false, "self": false],
                       "presence": ["enabled": false], "postgres_changes": [], "private": false]
        ])
        receive(task)
        heartbeat = Task { [weak self, weak task] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 20_000_000_000)
                guard !Task.isCancelled, let self, let task, self.socket === task else { return }
                if !self.joined {
                    self.reconnect(task)
                    return
                }
                self.send(topic: "phoenix", event: "heartbeat", payload: [:])
            }
        }
    }

    func updateToken(_ value: String) {
        token = value
        if joined { send(topic: topic, event: "access_token", payload: ["access_token": value]) }
    }

    func broadcast(_ message: [String: Any]) {
        guard joined else { return }
        var wire = message
        wire["from"] = settings.userId
        wire["callId"] = settings.id
        wire["replyTo"] = settings.remoteId
        send(topic: topic, event: "broadcast", payload: ["type": "broadcast", "event": "signal", "payload": wire])
    }

    func close() {
        stopped = true
        pendingOpen?.cancel()
        heartbeat?.cancel()
        socket?.cancel(with: .goingAway, reason: nil)
        socket = nil
        joined = false
    }

    private func send(topic: String, event: String, payload: [String: Any]) {
        guard let task = socket else { return }
        reference += 1
        let envelope: [String: Any] = ["topic": topic, "event": event, "payload": payload,
                                       "ref": String(reference), "join_ref": joinReference]
        guard let data = try? JSONSerialization.data(withJSONObject: envelope),
              let body = String(data: data, encoding: .utf8) else { return }
        task.send(.string(body)) { [weak self, weak task] error in
            guard error != nil, let task else { return }
            Task { @MainActor in self?.reconnect(task) }
        }
    }

    private func receive(_ task: URLSessionWebSocketTask) {
        task.receive { [weak self, weak task] result in
            guard let task else { return }
            Task { @MainActor in
                guard let self, self.socket === task else { return }
                switch result {
                case .success(.string(let body)):
                    self.handle(body, task: task)
                    if self.socket === task { self.receive(task) }
                case .success(.data):
                    self.receive(task)
                case .failure:
                    self.reconnect(task)
                @unknown default:
                    self.reconnect(task)
                }
            }
        }
    }

    private func handle(_ body: String, task: URLSessionWebSocketTask) {
        guard let json = try? JSONSerialization.jsonObject(with: Data(body.utf8)) as? [String: Any],
              json["topic"] as? String == topic, let event = json["event"] as? String,
              let payload = json["payload"] as? [String: Any] else { return }
        if event == "phx_reply", json["ref"] as? String == joinReference {
            if payload["status"] as? String == "ok" {
                joined = true
                onJoin?()
            } else {
                reconnect(task)
            }
        } else if event == "phx_close" || event == "phx_error" {
            reconnect(task)
        } else if event == "broadcast", payload["event"] as? String == "signal",
                  let message = payload["payload"] as? [String: Any],
                  message["from"] as? String == settings.partnerId,
                  message["callId"] as? String == settings.remoteId,
                  message["replyTo"] as? String == settings.id {
            onSignal?(message)
        }
    }

    private func reconnect(_ task: URLSessionWebSocketTask) {
        guard !stopped, socket === task else { return }
        joined = false
        heartbeat?.cancel()
        socket = nil
        task.cancel(with: .goingAway, reason: nil)
        pendingOpen?.cancel()
        pendingOpen = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            if !Task.isCancelled { self?.connect() }
        }
    }
}
