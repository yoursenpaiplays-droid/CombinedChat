#include "../src/json_frames.h"
#include <algorithm>
#include <cassert>
#include <vector>
#include <iostream>
int main(){
    const std::string first=R"({"items":[{"snippet":{"displayMessage":"hello } [ \" !"}}],"nextPageToken":"one"})";
    const std::string second=R"({"items":[],"nextPageToken":"two"})";
    for(const auto& input : {"[\n"+first+",\n"+second+"]",first+"\n"+second}) {
        for(std::size_t step=1;step<=input.size();++step){
            JsonFrames frames;std::vector<std::string> out;
            for(std::size_t i=0;i<input.size();i+=step)frames.feed(input.data()+i,std::min(step,input.size()-i),[&](const auto& raw){out.push_back(raw);});
            assert((out==std::vector<std::string>{first,second}));assert(!frames.incomplete());
        }
    }
    JsonFrames frames;frames.feed("{",1,[](const auto&){});assert(frames.incomplete());
    bool rejected=false;try{JsonFrames f;f.feed("<html>",6,[](const auto&){});}catch(const std::runtime_error&){rejected=true;}assert(rejected);
    std::cout<<"JSON frame tests passed\n";
}
