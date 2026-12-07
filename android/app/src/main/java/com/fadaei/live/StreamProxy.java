package com.fadaei.live;

import android.util.Base64;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Local loopback proxy for streams that require Referer / Cookie / User-Agent headers.
 * HLS playlists are rewritten so every variant, key and segment also travels through the proxy.
 */
public final class StreamProxy {
    private static final Pattern URI_ATTR = Pattern.compile("URI=\"([^\"]+)\"");
    private static final String[] SKIP_HEADERS = {
            "connection", "content-length", "accept-encoding", "transfer-encoding",
            "upgrade", "proxy-connection", "keep-alive", "te", "trailer"
    };

    private static volatile StreamProxy instance;

    private final ServerSocket server;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final Map<String, Config> configs = new ConcurrentHashMap<>();
    private final OkHttpClient plainClient;
    private final OkHttpClient insecureClient;
    private final SecureRandom random = new SecureRandom();

    public static synchronized StreamProxy start() throws IOException {
        if (instance == null) instance = new StreamProxy();
        return instance;
    }

    public static StreamProxy get() {
        return instance;
    }

    private StreamProxy() throws IOException {
        server = new ServerSocket(0, 40, InetAddress.getByName("127.0.0.1"));
        plainClient = new OkHttpClient.Builder()
                .connectTimeout(16, java.util.concurrent.TimeUnit.SECONDS)
                .readTimeout(28, java.util.concurrent.TimeUnit.SECONDS)
                .followRedirects(true)
                .followSslRedirects(true)
                .retryOnConnectionFailure(true)
                .build();
        OkHttpClient insecure;
        try {
            final TrustManager[] trustAll = new TrustManager[]{new X509TrustManager() {
                @Override public void checkClientTrusted(X509Certificate[] chain, String authType) {}
                @Override public void checkServerTrusted(X509Certificate[] chain, String authType) {}
                @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
            }};
            SSLContext context = SSLContext.getInstance("TLS");
            context.init(null, trustAll, new SecureRandom());
            insecure = new OkHttpClient.Builder()
                    .connectTimeout(16, java.util.concurrent.TimeUnit.SECONDS)
                    .readTimeout(28, java.util.concurrent.TimeUnit.SECONDS)
                    .followRedirects(true)
                    .followSslRedirects(true)
                    .retryOnConnectionFailure(true)
                    .sslSocketFactory(context.getSocketFactory(), (X509TrustManager) trustAll[0])
                    .hostnameVerifier((hostname, session) -> true)
                    .build();
        } catch (Exception error) {
            insecure = plainClient;
        }
        insecureClient = insecure;
        Thread thread = new Thread(this::acceptLoop, "fadaei-stream-proxy");
        thread.setDaemon(true);
        thread.start();
    }

    public int port() {
        return server.getLocalPort();
    }

    public String baseUrl() {
        return "http://127.0.0.1:" + port();
    }

    /** Register a remote stream and return a local URL that proxies it. */
    public String register(String url, String headersJson, boolean acceptSsl) {
        if (url == null || url.isEmpty()) return "";
        Config config = new Config(url, parseHeaders(headersJson), acceptSsl, authorityOf(url));
        String id = Long.toHexString(random.nextLong() & 0x7fffffffffffffffL);
        configs.put(id, config);
        if (configs.size() > 600) trimConfigs();
        return baseUrl() + "/s/" + id + "?u=" + encode(url);
    }

    private void trimConfigs() {
        int remove = configs.size() - 400;
        for (String key : configs.keySet()) {
            if (remove-- <= 0) break;
            configs.remove(key);
        }
    }

    private static Map<String, String> parseHeaders(String json) {
        Map<String, String> headers = new HashMap<>();
        if (json == null) return headers;
        // Small tolerant JSON-object parser for {"Name":"value"} — avoids a JSON dependency.
        int index = 0;
        while (index < json.length()) {
            int keyStart = json.indexOf('"', index);
            if (keyStart < 0) break;
            int keyEnd = json.indexOf('"', keyStart + 1);
            if (keyEnd < 0) break;
            String key = unescape(json.substring(keyStart + 1, keyEnd));
            int colon = json.indexOf(':', keyEnd + 1);
            if (colon < 0) break;
            int valueStart = json.indexOf('"', colon + 1);
            if (valueStart < 0) break;
            StringBuilder value = new StringBuilder();
            int cursor = valueStart + 1;
            boolean closed = false;
            while (cursor < json.length()) {
                char ch = json.charAt(cursor);
                if (ch == '\\') {
                    if (cursor + 1 < json.length()) {
                        value.append(unescapeChar(json.charAt(cursor + 1)));
                        cursor += 2;
                        continue;
                    }
                    break;
                }
                if (ch == '"') {
                    closed = true;
                    cursor += 1;
                    break;
                }
                value.append(ch);
                cursor += 1;
            }
            if (closed) headers.put(key, value.toString());
            index = cursor;
        }
        return headers;
    }

    private static String unescapeChar(char ch) {
        switch (ch) {
            case 'n': return "\n";
            case 'r': return "\r";
            case 't': return "\t";
            default: return String.valueOf(ch);
        }
    }

    private static String unescape(String value) {
        StringBuilder output = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i += 1) {
            char ch = value.charAt(i);
            if (ch == '\\' && i + 1 < value.length()) {
                output.append(unescapeChar(value.charAt(++i)));
            } else {
                output.append(ch);
            }
        }
        return output.toString();
    }

    private void acceptLoop() {
        while (!server.isClosed()) {
            try {
                final Socket socket = server.accept();
                pool.execute(() -> handle(socket));
            } catch (IOException error) {
                if (server.isClosed()) return;
            }
        }
    }

    private void handle(Socket socket) {
        try {
            socket.setSoTimeout(30_000);
            InputStream input = new BufferedInputStream(socket.getInputStream(), 16 * 1024);
            OutputStream output = new BufferedOutputStream(socket.getOutputStream(), 64 * 1024);
            byte[] head = readHead(input);
            if (head == null) {
                closeQuietly(socket);
                return;
            }
            String[] lines = new String(head, StandardCharsets.ISO_8859_1).split("\r\n");
            if (lines.length == 0) {
                closeQuietly(socket);
                return;
            }
            String[] requestLine = lines[0].split(" ");
            if (requestLine.length < 2) {
                closeQuietly(socket);
                return;
            }
            String method = requestLine[0].toUpperCase(Locale.US);
            String path = requestLine[1];

            Map<String, String> requestHeaders = new HashMap<>();
            for (int i = 1; i < lines.length; i += 1) {
                int colon = lines[i].indexOf(':');
                if (colon <= 0) continue;
                requestHeaders.put(lines[i].substring(0, colon).trim().toLowerCase(Locale.US), lines[i].substring(colon + 1).trim());
            }

            if ("OPTIONS".equals(method)) {
                writeCors(output, 204, "No Content", null);
                output.flush();
                closeQuietly(socket);
                return;
            }

            if (!path.startsWith("/s/")) {
                writeCors(output, 404, "Not Found", null);
                output.flush();
                closeQuietly(socket);
                return;
            }

            int query = path.indexOf('?');
            String route = query < 0 ? path : path.substring(0, query);
            String queryString = query < 0 ? "" : path.substring(query + 1);
            String id = route.substring(3);
            String target = null;
            for (String pair : queryString.split("&")) {
                if (pair.startsWith("u=")) {
                    target = decode(pair.substring(2));
                    break;
                }
            }
            Config config = configs.get(id);
            if (config == null || target == null || target.isEmpty()) {
                writeCors(output, 404, "Not Found", "text/plain; charset=utf-8");
                output.write("proxy session expired".getBytes(StandardCharsets.UTF_8));
                output.flush();
                closeQuietly(socket);
                return;
            }

            Request.Builder builder = new Request.Builder().url(target);
            String targetAuthority = authorityOf(target);
            for (Map.Entry<String, String> entry : config.headers.entrySet()) {
                String key = entry.getKey();
                if (key == null || entry.getValue() == null) continue;
                if (isSkippedHeader(key)) continue;
                // A Host header from the API is bound to the manifest host; never reuse it on segment CDNs.
                if ("host".equalsIgnoreCase(key) && !config.authority.equalsIgnoreCase(targetAuthority)) continue;
                try {
                    builder.header(key, entry.getValue());
                } catch (Exception ignored) {}
            }
            String range = requestHeaders.get("range");
            if (range != null) builder.header("Range", range);
            if (!config.headers.containsKey("Accept") && !config.headers.containsKey("accept")) {
                builder.header("Accept", "*/*");
            }
            if ("HEAD".equals(method)) builder.head(); else builder.get();

            OkHttpClient client = config.acceptSsl ? insecureClient : plainClient;
            Response response;
            try {
                response = client.newCall(builder.build()).execute();
            } catch (IOException error) {
                writeCors(output, 502, "Bad Gateway", "text/plain; charset=utf-8");
                output.write(("stream proxy error: " + error.getMessage()).getBytes(StandardCharsets.UTF_8));
                output.flush();
                closeQuietly(socket);
                return;
            }

            ResponseBody body = response.body();
            String contentType = response.header("Content-Type", "application/octet-stream");
            String lowerType = contentType == null ? "" : contentType.toLowerCase(Locale.US);
            String finalUrl = response.request().url().toString();
            String finalLower = finalUrl.toLowerCase(Locale.US);
            String targetLower = target.toLowerCase(Locale.US);
            boolean candidate = lowerType.startsWith("text/")
                    || lowerType.contains("mpegurl")
                    || lowerType.contains("m3u")
                    || finalLower.contains(".m3u8")
                    || targetLower.contains(".m3u8")
                    || finalLower.contains(".css")
                    || targetLower.contains(".css");

            if (candidate && body != null && !"HEAD".equals(method) && body.contentLength() <= 6L * 1024 * 1024) {
                byte[] payload = body.bytes();
                String text = new String(payload, StandardCharsets.UTF_8);
                if (text.contains("#EXTM3U")) {
                    String rewritten = rewritePlaylist(text, finalUrl, id);
                    writeUpstream(output, response, rewritten.getBytes(StandardCharsets.UTF_8), "application/vnd.apple.mpegurl", true);
                } else {
                    writeUpstream(output, response, payload, contentType, false);
                }
            } else {
                String outType = (lowerType.contains("mpegurl") || finalLower.contains(".m3u8") || targetLower.contains(".m3u8"))
                        ? "application/vnd.apple.mpegurl" : contentType;
                writeStream(output, response, body, outType, true);
            }
            output.flush();
            try { response.close(); } catch (Exception ignored) {}
            closeQuietly(socket);
        } catch (Exception error) {
            closeQuietly(socket);
        }
    }

    private boolean isSkippedHeader(String key) {
        String lower = key.toLowerCase(Locale.US);
        for (String skip : SKIP_HEADERS) if (skip.equals(lower)) return true;
        return false;
    }

    private String rewritePlaylist(String body, String baseUrl, String id) {
        StringBuilder output = new StringBuilder(body.length() + 512);
        String[] lines = body.split("\n", -1);
        for (String raw : lines) {
            String line = raw.endsWith("\r") ? raw.substring(0, raw.length() - 1) : raw;
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                output.append(line).append('\n');
                continue;
            }
            if (trimmed.startsWith("#")) {
                if (line.contains("URI=\"")) {
                    Matcher matcher = URI_ATTR.matcher(line);
                    StringBuffer buffer = new StringBuffer();
                    while (matcher.find()) {
                        String replacement = proxyFor(resolve(baseUrl, matcher.group(1)), id);
                        matcher.appendReplacement(buffer, Matcher.quoteReplacement("URI=\"" + replacement + "\""));
                    }
                    matcher.appendTail(buffer);
                    output.append(buffer).append('\n');
                } else {
                    output.append(line).append('\n');
                }
            } else {
                output.append(proxyFor(resolve(baseUrl, trimmed), id)).append('\n');
            }
        }
        return output.toString();
    }

    private String proxyFor(String url, String id) {
        if (url == null || url.isEmpty()) return url;
        String lower = url.toLowerCase(Locale.US);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) return url;
        return baseUrl() + "/s/" + id + "?u=" + encode(url);
    }

    private static String resolve(String baseUrl, String reference) {
        try {
            String lower = reference.toLowerCase(Locale.US);
            if (lower.startsWith("http://") || lower.startsWith("https://")) return reference;
            if (lower.startsWith("data:") || lower.startsWith("blob:")) return reference;
            URL base = new URL(baseUrl);
            URI resolved = base.toURI().resolve(reference);
            return resolved.toString();
        } catch (Exception error) {
            return reference;
        }
    }

    private void writeUpstream(OutputStream output, Response response, byte[] payload, String contentType, boolean cors) throws IOException {
        int code = response.code();
        StringBuilder head = new StringBuilder();
        head.append("HTTP/1.1 ").append(code).append(' ').append(reason(code)).append("\r\n");
        head.append("Content-Type: ").append(contentType).append("\r\n");
        head.append("Content-Length: ").append(payload.length).append("\r\n");
        String contentRange = response.header("Content-Range");
        if (contentRange != null) head.append("Content-Range: ").append(contentRange).append("\r\n");
        head.append("Accept-Ranges: bytes\r\n");
        if (cors) head.append("Cache-Control: no-store\r\n");
        head.append("Access-Control-Allow-Origin: *\r\n");
        head.append("Access-Control-Allow-Headers: *\r\n");
        head.append("Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n");
        head.append("Access-Control-Expose-Headers: *\r\n");
        head.append("Connection: close\r\n\r\n");
        output.write(head.toString().getBytes(StandardCharsets.ISO_8859_1));
        output.write(payload);
    }

    private void writeStream(OutputStream output, Response response, ResponseBody body, String contentType, boolean noStore) throws IOException {
        int code = response.code();
        StringBuilder head = new StringBuilder();
        head.append("HTTP/1.1 ").append(code).append(' ').append(reason(code)).append("\r\n");
        if (contentType != null && !contentType.isEmpty()) {
            head.append("Content-Type: ").append(contentType).append("\r\n");
        }
        long length = body != null ? body.contentLength() : -1;
        if (length >= 0) head.append("Content-Length: ").append(length).append("\r\n");
        String contentRange = response.header("Content-Range");
        if (contentRange != null) head.append("Content-Range: ").append(contentRange).append("\r\n");
        String acceptRanges = response.header("Accept-Ranges");
        head.append("Accept-Ranges: ").append(acceptRanges != null ? acceptRanges : "bytes").append("\r\n");
        if (noStore) head.append("Cache-Control: no-store\r\n");
        head.append("Access-Control-Allow-Origin: *\r\n");
        head.append("Access-Control-Allow-Headers: *\r\n");
        head.append("Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n");
        head.append("Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges\r\n");
        head.append("Connection: close\r\n\r\n");
        output.write(head.toString().getBytes(StandardCharsets.ISO_8859_1));
        if (body != null) {
            InputStream stream = body.byteStream();
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = stream.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
        }
    }

    private void writeCors(OutputStream output, int code, String reason, String contentType) throws IOException {
        StringBuilder head = new StringBuilder();
        head.append("HTTP/1.1 ").append(code).append(' ').append(reason).append("\r\n");
        if (contentType != null) head.append("Content-Type: ").append(contentType).append("\r\n");
        head.append("Content-Length: 0\r\n");
        head.append("Access-Control-Allow-Origin: *\r\n");
        head.append("Access-Control-Allow-Headers: *\r\n");
        head.append("Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n");
        head.append("Connection: close\r\n\r\n");
        output.write(head.toString().getBytes(StandardCharsets.ISO_8859_1));
    }

    private static String reason(int code) {
        switch (code) {
            case 200: return "OK";
            case 204: return "No Content";
            case 206: return "Partial Content";
            case 301: return "Moved Permanently";
            case 302: return "Found";
            case 304: return "Not Modified";
            case 400: return "Bad Request";
            case 401: return "Unauthorized";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 416: return "Range Not Satisfiable";
            case 500: return "Internal Server Error";
            case 502: return "Bad Gateway";
            case 503: return "Service Unavailable";
            default: return code < 400 ? "OK" : "Error";
        }
    }

    private static byte[] readHead(InputStream input) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream(4096);
        int state = 0;
        int value;
        while ((value = input.read()) != -1) {
            buffer.write(value);
            if (state == 0 && value == '\r') state = 1;
            else if (state == 1 && value == '\n') state = 2;
            else if (state == 2 && value == '\r') state = 3;
            else if (state == 3 && value == '\n') return buffer.toByteArray();
            else state = 0;
            if (buffer.size() > 96 * 1024) return null;
        }
        return buffer.size() > 0 ? buffer.toByteArray() : null;
    }

    private static String encode(String value) {
        return Base64.encodeToString(value.getBytes(StandardCharsets.UTF_8),
                Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }

    private static String decode(String value) {
        try {
            return new String(Base64.decode(value, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING), StandardCharsets.UTF_8);
        } catch (Exception error) {
            return "";
        }
    }

    private static void closeQuietly(Socket socket) {
        try { socket.close(); } catch (Exception ignored) {}
    }

    private static String authorityOf(String url) {
        try {
            URL parsed = new URL(url);
            return parsed.getAuthority() == null ? "" : parsed.getAuthority();
        } catch (Exception error) {
            return "";
        }
    }

    private static final class Config {
        final String url;
        final Map<String, String> headers;
        final boolean acceptSsl;
        final String authority;

        Config(String url, Map<String, String> headers, boolean acceptSsl, String authority) {
            this.url = url;
            this.headers = headers;
            this.acceptSsl = acceptSsl;
            this.authority = authority == null ? "" : authority;
        }
    }
}
