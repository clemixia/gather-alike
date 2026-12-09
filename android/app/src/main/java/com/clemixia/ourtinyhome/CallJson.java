package com.clemixia.ourtinyhome;

import org.json.JSONException;
import org.json.JSONObject;

final class CallJson {
    private CallJson() {}

    static JSONObject object(Object... entries) {
        JSONObject result = new JSONObject();
        try {
            for (int i = 0; i < entries.length; i += 2) result.put((String) entries[i], entries[i + 1]);
        } catch (JSONException exception) {
            throw new IllegalArgumentException("Invalid call message", exception);
        }
        return result;
    }

    static JSONObject read(String message) {
        if (message == null) return null;
        try {
            return new JSONObject(message);
        } catch (JSONException ignored) {
            return null;
        }
    }
}
