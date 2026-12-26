#include <httplib.h>
#include <nlohmann/json.hpp>
#include "json_frames.h"
#include <windows.h>
#include <winhttp.h>
#include <algorithm>
#include <chrono>
#include <cctype>
#include <condition_variable>
#include <deque>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>
#include <cstdint>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <thread>
#include <unordered_set>
#include <utility>
#include <vector>
using json = nlohmann::json;
using namespace std::chrono_literals;
struct Handle {
    HINTERNET h = nullptr;
    explicit Handle(HINTERNET v): h(v) { if (!h) throw std::runtime_error("WinHTTP handle error " + std::to_string(GetLastError())); }
    ~Handle() { if (h) WinHttpCloseHandle(h); }
    Handle(const Handle&) = delete; Handle& operator=(const Handle&) = delete;
    operator HINTERNET() const { return h; }
};
void check(BOOL ok) { if (!ok) throw std::runtime_error("WinHTTP error " + std::to_string(GetLastError())); }
std::wstring wide(const std::string& s) { return std::wstring(s.begin(), s.end()); } // used only for ASCII URLs/headers
std::string encode(const std::string& s) {
    const char* hex="0123456789ABCDEF"; std::string out;
    for(unsigned char c:s) { if((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='-'||c=='_'||c=='.'||c=='~') out+=char(c); else { out+='%'; out+=hex[c>>4]; out+=hex[c&15]; } } return out;
}
struct Reply { DWORD status; json body; };
Reply http(const std::string& host, const std::string& path, const std::string& method="GET", const std::string& headers="", const std::string& body="") {
    Handle session(WinHttpOpen(L"RuvviChatLite/0.2", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, nullptr,nullptr,0));
    check(WinHttpSetTimeouts(session, 10000,10000,10000,15000));
    Handle conn(WinHttpConnect(session, wide(host).c_str(), INTERNET_DEFAULT_HTTPS_PORT,0));
    Handle req(WinHttpOpenRequest(conn,wide(method).c_str(),wide(path).c_str(),nullptr,WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,WINHTTP_FLAG_SECURE));
    if(!headers.empty()) check(WinHttpAddRequestHeaders(req,wide(headers).c_str(),DWORD(-1),WINHTTP_ADDREQ_FLAG_ADD));
    check(WinHttpSendRequest(req,WINHTTP_NO_ADDITIONAL_HEADERS,0,body.empty()?WINHTTP_NO_REQUEST_DATA:const_cast<char*>(body.data()),DWORD(body.size()),DWORD(body.size()),0));
    check(WinHttpReceiveResponse(req,nullptr)); DWORD status=0, size=sizeof(status);
    check(WinHttpQueryHeaders(req,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,WINHTTP_HEADER_NAME_BY_INDEX,&status,&size,WINHTTP_NO_HEADER_INDEX));
    std::string text; char buf[8192]; DWORD n=0;
    do {check(WinHttpReadData(req,buf,sizeof(buf),&n)); text.append(buf,n); if(text.size()>4*1024*1024) throw std::runtime_error("HTTP response too large");} while(n);
    return {status,json::parse(text,nullptr,false)};
}
std::mutex logMutex;
void log(const std::string& s){std::lock_guard<std::mutex> l(logMutex); std::cout<<s<<std::endl;}
std::mutex mu; std::condition_variable cv; std::deque<json> history; std::unordered_set<std::string> seen; std::deque<std::string> seenOrder; uint64_t seq=0;
void publish(
    std::string source,
    std::string name,
    std::string text,
    std::string id = "",
    bool paid = false,
    std::string authorId = "",
    json fragments = json::array()
) {
    if (text.empty()) return;

    std::lock_guard<std::mutex> l(mu);

    if (!id.empty()) {
        std::string key = source + ":" + id;

        if (!seen.insert(key).second) return;

        seenOrder.push_back(key);

        if (seenOrder.size() > 1000) {
            seen.erase(seenOrder.front());
            seenOrder.pop_front();
        }
    }

    history.push_back({
        { "seq", ++seq },
        { "action", "message" },
        { "id", id },
        { "authorId", authorId },
        { "source", source },
        { "name", name },
        { "text", text },
        { "paid", paid },
        { "fragments", std::move(fragments) }
        });

    if (history.size() > 100)
        history.pop_front();

    cv.notify_all();
}
void removeChat(
    std::string source,
    std::string action,
    std::string target = ""
) {
    if (action != "clear" && target.empty())
        return;

    std::lock_guard<std::mutex> l(mu);

    if (action == "delete") {
        std::string key = source + ":" + target;

        if (seen.insert(key).second)
            seenOrder.push_back(key);

        while (seenOrder.size() > 1000) {
            seen.erase(seenOrder.front());
            seenOrder.pop_front();
        }
    }

    history.erase(
        std::remove_if(
            history.begin(),
            history.end(),
            [&](const json& m) {
                if (m.value("source", "") != source)
                    return false;

                if (m.value("action", "") != "message")
                    return false;

                if (action == "delete")
                    return m.value("id", "") == target;

                if (action == "clear_user")
                    return m.value("authorId", "") == target;

                return action == "clear";
            }
        ),
        history.end()
    );

    history.push_back({
        { "seq", ++seq },
        { "action", action },
        { "source", source },
        { "target", target }
        });

    if (history.size() > 100)
        history.pop_front();

    cv.notify_all();
}
// Official REST streaming endpoint; no gRPC runtime or generated protobuf code.
void youtube(std::string key,std::string video){
    if(key.empty()||video.empty()){log("[YouTube] Disabled (add API key and video ID to config.json).");return;}
    std::string page, chat;
    for(;;){try{
        if(chat.empty()){
            auto r=http("www.googleapis.com","/youtube/v3/videos?part=liveStreamingDetails&id="+encode(video)+"&key="+encode(key));
            if(r.status==400||r.status==401||r.status==403){log("[YouTube] videos.list rejected; check API key, API enabled and quota. HTTP "+std::to_string(r.status));return;}
            if(r.status!=200)throw std::runtime_error("videos.list HTTP "+std::to_string(r.status));
            auto items=r.body.at("items"); if(items.empty()){log("[YouTube] Video unavailable; check the video ID and visibility.");return;}
            chat=items.at(0).value("liveStreamingDetails",json::object()).value("activeLiveChatId","");
            if(chat.empty()){log("[YouTube] Waiting for active live chat...");std::this_thread::sleep_for(30s);continue;}
        }
        std::string path="/youtube/v3/liveChat/messages/stream?part=id%2Csnippet%2CauthorDetails&liveChatId="+encode(chat)+"&key="+encode(key);
        if(!page.empty())path+="&pageToken="+encode(page);
        Handle session(WinHttpOpen(L"RuvviChatLite/0.2",WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,nullptr,nullptr,0));
        check(WinHttpSetTimeouts(session,10000,10000,10000,40000));
        Handle conn(WinHttpConnect(session,L"youtube.googleapis.com",INTERNET_DEFAULT_HTTPS_PORT,0));
        Handle req(WinHttpOpenRequest(conn,L"GET",wide(path).c_str(),nullptr,WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,WINHTTP_FLAG_SECURE));
        check(WinHttpAddRequestHeaders(req,L"Accept: application/json\r\n",DWORD(-1),WINHTTP_ADDREQ_FLAG_ADD));
        check(WinHttpSendRequest(req,WINHTTP_NO_ADDITIONAL_HEADERS,0,WINHTTP_NO_REQUEST_DATA,0,0,0));
        check(WinHttpReceiveResponse(req,nullptr));
        DWORD status=0, sz=sizeof(status);
        check(WinHttpQueryHeaders(req,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,WINHTTP_HEADER_NAME_BY_INDEX,&status,&sz,WINHTTP_NO_HEADER_INDEX));
        if(status==400||status==401||status==403||status==404){log("[YouTube] streamList HTTP "+std::to_string(status)+". Check API key, public live chat, video ID and quota. Restart after fixing.");return;}
        if(status!=200)throw std::runtime_error("streamList HTTP "+std::to_string(status));
        JsonFrames frames; bool ended=false, received=false, apiError=false;
        char buf[8192];DWORD count=0;
        for(;;){
            DWORD available = 0;

            check(WinHttpQueryDataAvailable(req, &available));

            if (!available) break;

            DWORD toRead = std::min<DWORD>(
                available, static_cast<DWORD>(sizeof(buf))
            );

            check(WinHttpReadData(req, buf, toRead, &count));

            if (!count) break;
            frames.feed(buf,count,[&](const std::string& raw){
                auto j=json::parse(raw);
                if(j.contains("error")){log("[YouTube] API returned an error in the stream; restart after checking credentials or quota.");apiError=true;return;}
                if(!received){log("[YouTube] Receiving live chat.");received=true;}
                if(j.contains("nextPageToken"))page=j.at("nextPageToken").get<std::string>();
                for (const auto& item : j.value("items", json::array())) {
                    if (!item.contains("snippet")) continue;
                    const auto& snippet = item.at("snippet");
                    const auto type = snippet.value("type", "");

                    // Process silent moderation events before requiring authorDetails.
                    if (type == "messageDeletedEvent") {
                        removeChat("youtube", "delete",
                            snippet.value("messageDeletedDetails", json::object())
                                   .value("deletedMessageId", ""));
                        continue;
                    }
                    if (type == "messageRetractedEvent") {
                        removeChat("youtube", "delete",
                            snippet.value("messageRetractedDetails", json::object())
                                   .value("retractedMessageId", ""));
                        continue;
                    }
                    if (type == "tombstone") {
                        removeChat("youtube", "delete", item.value("id", ""));
                        continue;
                    }
                    if (type == "userBannedEvent") {
                        removeChat("youtube", "clear_user",
                            snippet.value("userBannedDetails", json::object())
                                   .value("bannedUserDetails", json::object())
                                   .value("channelId", ""));
                        continue;
                    }

                    if (!item.contains("authorDetails")) continue;
                    if (type != "textMessageEvent" &&
                        type != "superChatEvent" &&
                        type != "superStickerEvent" &&
                        type != "memberMilestoneChatEvent") continue;

                    const auto& author = item.at("authorDetails");
                    publish("youtube", author.value("displayName", "Viewer"),
                            snippet.value("displayMessage", ""), item.value("id", ""),
                            type == "superChatEvent" || type == "superStickerEvent",
                            author.value("channelId", snippet.value("authorChannelId", "")));
                }
                if(j.contains("offlineAt")&&!j.at("offlineAt").is_null())ended=true;
            });
            if(ended||apiError)break;
        }
        if(ended){log("[YouTube] Stream ended.");return;}
        if(apiError)return;
        if(!received||frames.incomplete()){log("[YouTube] Stream ended without a complete response; retrying.");std::this_thread::sleep_for(5s);}
        else std::this_thread::sleep_for(250ms);
        continue; // the server normally closes the short-lived stream; resume using the latest page token
    }catch(const std::exception& e){log(std::string("[YouTube] ")+e.what());}std::this_thread::sleep_for(10s);}
}
const std::string formHeader="Content-Type: application/x-www-form-urlencoded\r\n";
json twitchLogin(const std::string& client){
    auto d=http("id.twitch.tv","/oauth2/device","POST",formHeader,"client_id="+encode(client)+"&scopes=user%3Aread%3Achat");
    if(d.status!=200)throw std::runtime_error("Device authorization HTTP "+std::to_string(d.status));
    log("[Twitch] Open: "+d.body.at("verification_uri").get<std::string>()+"   Code: "+d.body.at("user_code").get<std::string>());
    int interval=std::max(5,d.body.value("interval",5));auto until=std::chrono::steady_clock::now()+std::chrono::seconds(d.body.value("expires_in",1800));
    while(std::chrono::steady_clock::now()<until){std::this_thread::sleep_for(std::chrono::seconds(interval));
        auto t=http("id.twitch.tv","/oauth2/token","POST",formHeader,"client_id="+encode(client)+"&scopes=user%3Aread%3Achat&device_code="+encode(d.body.at("device_code").get<std::string>())+"&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code");
        if(t.status==200)return t.body;
        auto msg=t.body.is_object()?t.body.value("message",""):"";if(msg=="slow_down"||t.status==429){interval+=5;continue;}if(msg!="authorization_pending")throw std::runtime_error("Device token HTTP "+std::to_string(t.status));
    }throw std::runtime_error("Device authorization expired");
}
struct TwitchToken {std::string access, refresh; std::chrono::steady_clock::time_point expiry;};
TwitchToken tokenFrom(const json& j){return {j.at("access_token").get<std::string>(),j.at("refresh_token").get<std::string>(),std::chrono::steady_clock::now()+std::chrono::seconds(std::max(1,j.value("expires_in",3600)-120))};}
void refreshTwitch(const std::string& client,TwitchToken& t){auto r=http("id.twitch.tv","/oauth2/token","POST",formHeader,"client_id="+encode(client)+"&grant_type=refresh_token&refresh_token="+encode(t.refresh));if(r.status!=200){log("[Twitch] Refresh failed; authorization required again.");t=tokenFrom(twitchLogin(client));}else t=tokenFrom(r.body);}
std::string headers(const std::string& client,const TwitchToken& t){return "Client-Id: "+client+"\r\nAuthorization: Bearer "+t.access+"\r\n";}
std::string validate(const std::string& client,const TwitchToken& t){auto v=http("id.twitch.tv","/oauth2/validate","GET","Authorization: OAuth "+t.access+"\r\n");if(v.status!=200||v.body.value("client_id","")!=client)throw std::runtime_error("Twitch token validation failed");return v.body.at("user_id").get<std::string>();}
// Twitch already supplies ordered text/emote fragments in EventSub.
// Keep only the small fields the overlay needs. No extra API request.
json twitchFragments(const json& message) {
    json result = json::array();
    auto parts = message.value("fragments", json::array());
    if (!parts.is_array()) return result;
    for (const auto& part : parts) {
        if (!part.is_object()) continue;
        json out = {{"text", part.value("text", "")}};
        if (part.value("type", "") == "emote" &&
            part.contains("emote") && part["emote"].is_object()) {
            const auto& emote = part["emote"];
            out["emoteId"] = emote.value("id", "");
            bool animated = false;
            const auto formats = emote.value("format", json::array());
            if (formats.is_array()) {
                for (const auto& format : formats)
                    if (format == "animated") animated = true;
            }
            out["animated"] = animated;
        }
        result.push_back(std::move(out));
    }
    return result;
}

// Derive YouTube shortcode -> local filename from web/emotes.
// Example: _sleepy.png becomes :_sleepy:; face-blue-smiling.webp becomes
// :face-blue-smiling:. Known file types only; no network lookups.
json localEmoteMap(const std::filesystem::path& dir) {
    json result = json::object();
    std::error_code ec;
    std::filesystem::directory_iterator it(dir, ec), end;
    for (; !ec && it != end; it.increment(ec)) {
        std::error_code fileError;
        if (!it->is_regular_file(fileError) || fileError) continue;
        const auto path = it->path();
        auto ext = path.extension().u8string();
        std::transform(ext.begin(), ext.end(), ext.begin(),
            [](unsigned char c) {return static_cast<char>(std::tolower(c));});
        if (ext != ".png" && ext != ".webp" && ext != ".gif" &&
            ext != ".jpg" && ext != ".jpeg") continue;
        const auto stem = path.stem().u8string();
        if (stem.empty() || stem.size() > 100) continue;
        if (!std::all_of(stem.begin(), stem.end(), [](unsigned char c) {
            return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ||
                (c >= '0' && c <= '9') || c == '_' || c == '-';
        })) continue;
        result[":" + stem + ":"] = path.filename().u8string();
    }
    return result;
}

// A fresh connection after a disconnect is deliberately used in this starter.
void twitch(std::string client,std::string login){
    if(client.empty()){log("[Twitch] Disabled (add client ID to config.json).");return;}
    TwitchToken t;try{t=tokenFrom(twitchLogin(client));}catch(const std::exception& e){log(std::string("[Twitch] ")+e.what()+"; restart to retry.");return;}
    for(;;){try{
        if(std::chrono::steady_clock::now()>=t.expiry)refreshTwitch(client,t);
        auto user=validate(client,t);auto channel=user;
        if(!login.empty()){auto r=http("api.twitch.tv","/helix/users?login="+encode(login),"GET",headers(client,t));if(r.status!=200||r.body.at("data").empty())throw std::runtime_error("Twitch channel not found");channel=r.body.at("data").at(0).at("id").get<std::string>();}
        Handle session(WinHttpOpen(L"RuvviChatLite/0.2",WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,nullptr,nullptr,0));check(WinHttpSetTimeouts(session,10000,10000,10000,35000));
        Handle conn(WinHttpConnect(session,L"eventsub.wss.twitch.tv",INTERNET_DEFAULT_HTTPS_PORT,0));
        Handle req(WinHttpOpenRequest(conn,L"GET",L"/ws",nullptr,WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,WINHTTP_FLAG_SECURE));
        check(WinHttpSetOption(req,WINHTTP_OPTION_UPGRADE_TO_WEB_SOCKET,nullptr,0));check(WinHttpSendRequest(req,WINHTTP_NO_ADDITIONAL_HEADERS,0,WINHTTP_NO_REQUEST_DATA,0,0,0));check(WinHttpReceiveResponse(req,nullptr));
        Handle ws(WinHttpWebSocketCompleteUpgrade(req,0));
        DWORD timeout=35000; WinHttpSetOption(ws,WINHTTP_OPTION_RECEIVE_TIMEOUT,&timeout,sizeof(timeout));
        auto lastValidation=std::chrono::steady_clock::now();std::string frame;bool subscribed=false;
        while(true){char buffer[8192];DWORD bytes=0;WINHTTP_WEB_SOCKET_BUFFER_TYPE type;
            auto err=WinHttpWebSocketReceive(ws,buffer,sizeof(buffer),&bytes,&type);if(err!=NO_ERROR||type==WINHTTP_WEB_SOCKET_CLOSE_BUFFER_TYPE)break;
            frame.append(buffer,bytes);if(frame.size()>1024*1024)break;
            if(type==WINHTTP_WEB_SOCKET_UTF8_FRAGMENT_BUFFER_TYPE||type==WINHTTP_WEB_SOCKET_BINARY_FRAGMENT_BUFFER_TYPE)continue;
            auto j=json::parse(frame,nullptr,false);frame.clear();if(!j.is_object())continue;
            auto kind=j.at("metadata").value("message_type","");
            if (kind == "session_welcome" && !subscribed) {
                auto sid = j.at("payload").at("session").at("id");
                for (const std::string type : {
                    "channel.chat.message",
                    "channel.chat.message_delete",
                    "channel.chat.clear_user_messages",
                    "channel.chat.clear"
                }) {
                    json b = {
                        {"type", type},
                        {"version", "1"},
                        {"condition", {
                            {"broadcaster_user_id", channel},
                            {"user_id", user}
                        }},
                        {"transport", {
                            {"method", "websocket"},
                            {"session_id", sid}
                        }}
                    };
                    auto r = http("api.twitch.tv", "/helix/eventsub/subscriptions",
                                  "POST", headers(client, t) +
                                  "Content-Type: application/json\r\n", b.dump());
                    if (r.status != 202)
                        throw std::runtime_error("Subscription failed: " + type +
                                                 " HTTP " + std::to_string(r.status));
                }
                subscribed = true;
                log("[Twitch] Connected to chat with moderation support.");
            } else if (kind == "notification") {
                const auto& payload = j.at("payload");
                const auto& event = payload.at("event");
                const auto type = payload.at("subscription").value("type", "");

                if (type == "channel.chat.message") {
                    publish("twitch", event.value("chatter_user_name", "Viewer"),
                            event.at("message").value("text", ""),
                            event.value("message_id", ""),
                            event.contains("cheer") && !event["cheer"].is_null(),
                            event.value("chatter_user_id", ""),
                            twitchFragments(event.at("message")));
                } else if (type == "channel.chat.message_delete") {
                    removeChat("twitch", "delete", event.value("message_id", ""));
                } else if (type == "channel.chat.clear_user_messages") {
                    removeChat("twitch", "clear_user", event.value("target_user_id", ""));
                } else if (type == "channel.chat.clear") {
                    removeChat("twitch", "clear");
                }
            }
            else if(kind=="revocation"){log("[Twitch] Subscription revoked; restart to authorize again.");return;}
            else if(kind=="session_reconnect")break;
            auto now=std::chrono::steady_clock::now();if(now>=t.expiry)break;
            if(now-lastValidation>=50min){validate(client,t);lastValidation=now;}
        }
    }catch(const std::exception& e){log(std::string("[Twitch] ")+e.what());}
    std::this_thread::sleep_for(5s);log("[Twitch] Reconnecting...");}
}
int main(){
    try{
        SetConsoleOutputCP(CP_UTF8);
        wchar_t exe[MAX_PATH]; DWORD n=GetModuleFileNameW(nullptr,exe,MAX_PATH);if(!n||n==MAX_PATH)throw std::runtime_error("Cannot find executable directory");
        auto web=(std::filesystem::path(exe).parent_path()/"web").string();
        json cfg=json::object();std::ifstream f("config.json");if(f)f>>cfg;
        httplib::Server server;server.new_task_queue=[] {return new httplib::ThreadPool(8);};
        server.set_pre_routing_handler([](const httplib::Request& req,httplib::Response& res){
            if(req.get_header_value("Host")!="127.0.0.1:8787"){res.status=403;return httplib::Server::HandlerResponse::Handled;}
            return httplib::Server::HandlerResponse::Unhandled;
        });
        if(!server.set_mount_point("/static",web))throw std::runtime_error("Missing web folder; run build.bat");
        auto file=[web](const std::string& name,httplib::Response& res){std::ifstream in(std::filesystem::path(web)/name,std::ios::binary);if(!in){res.status=404;return;}res.set_content(std::string(std::istreambuf_iterator<char>(in),{}),"text/html; charset=utf-8");};
        server.Get("/",[&](const auto&,auto& res){file("dashboard.html",res);});
        server.Get("/emote-map", [web](const auto&, auto& res) {
            res.set_header("Cache-Control", "no-cache");
            res.set_content(localEmoteMap(std::filesystem::path(web) / "emotes").dump(),
                            "application/json; charset=utf-8");
        });

        server.Get(R"(/chat(?:/youtube|/twitch)?)",[&](const auto&,auto& res){file("overlay.html",res);});
        server.Post("/test",[](const httplib::Request& req,httplib::Response& res){if(req.get_header_value("Origin")!="http://127.0.0.1:8787"){res.status=403;return;}publish("youtube","BunnyEnjoyer","Hiii Ruvvi!! 🐰");publish("twitch","SleepyBun","Good luck with the stream!");res.set_content("OK","text/plain");});
        server.Get("/events",[](const httplib::Request& req,httplib::Response& res){
            std::string filter=req.has_param("source")?req.get_param_value("source"):"all";auto cursor=std::make_shared<uint64_t>(0);
            res.set_header("Cache-Control","no-cache");res.set_header("X-Accel-Buffering","no");
            res.set_chunked_content_provider("text/event-stream",[cursor,filter](size_t,httplib::DataSink& sink){
                std::vector<json> messages;{std::unique_lock<std::mutex> l(mu);cv.wait_for(l,10s,[&]{return seq>*cursor;});for(const auto& m:history){if(m.at("seq").get<uint64_t>()>*cursor&&(filter=="all"||m.at("source")==filter))messages.push_back(m);}*cursor=seq;}
                if(!sink.is_writable())return false;std::string out=": heartbeat\n\n";for(const auto& m:messages)out+="data: "+m.dump()+"\n\n";return sink.write(out.data(),out.size());
            });
        });
        if(!server.bind_to_port("127.0.0.1",8787))throw std::runtime_error("Port 8787 is already in use");
        log("RuvviChat Lite: http://127.0.0.1:8787/  (close this window to stop)");
        std::thread(youtube,cfg.value("youtube_api_key",""),cfg.value("youtube_video_id","")).detach();
        std::thread(twitch,cfg.value("twitch_client_id",""),cfg.value("twitch_channel","")).detach();
        server.listen_after_bind();
    }catch(const std::exception& e){log(std::string("Error: ")+e.what());return 1;}return 0;
}
