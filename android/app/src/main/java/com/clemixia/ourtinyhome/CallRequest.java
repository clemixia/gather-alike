package com.clemixia.ourtinyhome;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import okhttp3.HttpUrl;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.webrtc.PeerConnection;

final class CallRequest {
    final String id;
    final String remoteId;
    final String userId;
    final String partnerId;
    final String topic;
    final String accessToken;
    final boolean polite;
    final boolean mic;
    final HttpUrl signalingUrl;
    final List<PeerConnection.IceServer> iceServers;

    CallRequest(JSONObject data) throws JSONException {
        id = UUID.fromString(data.getString("id")).toString();
        remoteId = UUID.fromString(data.getString("remoteId")).toString();
        userId = data.getString("userId");
        partnerId = data.getString("partnerId");
        topic = "realtime:call:" + data.getString("coupleId");
        accessToken = data.getString("accessToken");
        polite = data.getBoolean("polite");
        mic = data.getBoolean("mic");

        HttpUrl base = HttpUrl.get(data.getString("supabaseUrl"));
        if (!base.isHttps() || !base.username().isEmpty() || !base.password().isEmpty() || accessToken.isEmpty()) {
            throw new IllegalArgumentException("Secure Realtime connection required");
        }
        signalingUrl = base.newBuilder().encodedPath("/realtime/v1/websocket").query(null).fragment(null)
            .addQueryParameter("apikey", data.getString("supabaseKey")).addQueryParameter("vsn", "1.0.0").build();

        iceServers = new ArrayList<>();
        JSONArray servers = data.getJSONArray("iceServers");
        for (int i = 0; i < servers.length(); i++) {
            JSONObject server = servers.getJSONObject(i);
            List<String> urls = new ArrayList<>();
            JSONArray list = server.optJSONArray("urls");
            if (list == null) {
                urls.add(server.getString("urls"));
            } else {
                for (int j = 0; j < list.length(); j++) urls.add(list.getString(j));
            }
            if (!urls.isEmpty()) {
                iceServers.add(PeerConnection.IceServer.builder(urls)
                    .setUsername(server.optString("username")).setPassword(server.optString("credential")).createIceServer());
            }
        }
    }
}
