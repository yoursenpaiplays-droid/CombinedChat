#pragma once
#include <string>
#include <stdexcept>
#include <cstddef>

// Frames top-level JSON objects in a streamed JSON array or object sequence.
// Tracks strings and escapes across arbitrary network chunk boundaries.
class JsonFrames {
    std::string object;
    std::size_t depth = 0;
    bool quoted = false, escaped = false;
public:
    template<class Consumer> void feed(const char* data, std::size_t n, Consumer consume) {
        for (std::size_t i=0; i<n; ++i) {
            char c=data[i];
            if (!depth) {
                if (c==' ' || c=='\r' || c=='\n' || c=='\t' || c=='[' || c==']' || c==',') continue;
                if (c!='{') throw std::runtime_error("Unexpected YouTube streaming response format");
                object.assign(1,c); depth=1; quoted=false; escaped=false; continue;
            }
            object+=c;
            if (object.size()>8*1024*1024) throw std::runtime_error("YouTube response frame too large");
            if (quoted) {
                if (escaped) escaped=false;
                else if (c=='\\') escaped=true;
                else if (c=='"') quoted=false;
            } else {
                if (c=='"') quoted=true;
                else if (c=='{' || c=='[') ++depth;
                else if (c=='}' || c==']') {
                    if (--depth==0) { consume(object); object.clear(); }
                }
            }
        }
    }
    bool incomplete() const {return depth!=0;}
};
