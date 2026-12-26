const chat = document.getElementById('chat');
const source = location.pathname.split('/')[2] || 'all';
const stream = new EventSource('/events?source=' + encodeURIComponent(source));

/* ===== TOP ALIGNMENT ===== */

chat.style.top = '0';
chat.style.bottom = 'auto';
chat.style.justifyContent = 'flex-start';

/* ===== SETTINGS ===== */

let last = 0;
const maxMessages = 4;

/* ===== DUPLICATE BOT MESSAGE FILTER ===== */

const botNames = new Set(['streamlabs']);
const recentBotMessages = new Map();
const duplicateWindow = 60000;

function trimMessages() {
    while (chat.children.length > maxMessages) {
        chat.firstElementChild.remove();
    }

    while (chat.children.length > 1 &&
           chat.scrollHeight > window.innerHeight) {
        chat.firstElementChild.remove();
    }
}

/* ===== YOUTUBE BUILT-IN EMOTES ===== */

// Public YouTube CDN emote mappings:
// https://gist.github.com/brainwo/8ea346ff73ace01aa5b7dd23014246e6
// https://gist.github.com/ZonianMidian/fc833761e7d31a3e64cd0ff288d61067

const youtubeBuiltInEmoteIds = Object.freeze({
    ":baseball-white-cap-out:": "8DaGaXfaBN0c-ZsZ-1WqPJ6H9TsJOlUUQQEoXvmdROphZE9vdRtN0867Gb2YZcm2x38E9Q",
    ":body-blue-raised-arms:": "2Jds3I9UKOfgjid97b_nlDU4X2t5MgjTof8yseCp7M-6ZhOhRkPGSPfYwmE9HjCibsfA1Uzo",
    ":body-green-covering-eyes:": "UR8ydcU3gz360bzDsprB6d1klFSQyVzgn-Fkgu13dIKPj3iS8OtG1bhBUXPdj9pMwtM00ro",
    ":body-turquoise-yoga-pose:": "GW3otW7CmWpuayb7Ddo0ux5c-OvmPZ2K3vaytJi8bHFjcn-ulT8vcHMNcqVqMp1j2lit2Vw",
    ":buffering:": "5gfMEfdqO9CiLwhN9Mq7VI6--T2QFp8AXNNy5Fo7btfY6fRKkThWq35SCZ6SPMVCjg-sUA",
    ":card-red-penalty:": "uRDUMIeAHnNsaIaShtRkQ6hO0vycbNH_BQT7i3PWetFJb09q88RTjxwzToBy9Cez20D7hA",
    ":cat-orange-whistling:": "0ocqEmuhrKCK87_J21lBkvjW70wRGC32-Buwk6TP4352CgcNjL6ug8zcsel6JiPbE58xhq5g",
    ":chillwcat:": "y03dFcPc1B7CO20zgQYzhcRPka5Bhs6iSg57MaxJdhaLidFvvXBLf_i4_SHG7zJ_2VpBMNs",
    ":chillwdog:": "Ir9mDxzUi0mbqyYdJ3N9Lq7bN5Xdt0Q7fEYFngN3GYAcJT_tccH1as1PKmInnpt2cbWOam4",
    ":clock-turquoise-looking-up:": "tDnDkDZykkJTrsWEJPlRF30rmbek2wcDcAIymruOvSLTsUFIZHoAiYTRe9OtO-80lDfFGvo",
    ":dothefive:": "-nM0DOd49969h3GNcl705Ti1fIf1ZG_E3JxcOUVV-qPfCW6jY8xZ98caNLHkVSGRTSEb7Y9y",
    ":elbowbump:": "2ou58X5XuhTrxjtIM2wew1f-HKRhN_T5SILQgHE-WD9dySzzJdGwL4R1gpKiJXcbtq6sjQ",
    ":elbowcough:": "DTR9bZd1HOqpRJyz9TKiLb0cqe5Hb84Yi_79A6LWlN1tY-5kXqLDXRmtYVKE9rcqzEghmw",
    ":eyes-pink-heart-shape:": "5vzlCQfQQdzsG7nlQzD8eNjtyLlnATwFwGvrMpC8dgLcosNhWLXu8NN9qIS3HZjJYd872dM",
    ":eyes-purple-crying:": "FrYgdeZPpvXs-6Mp305ZiimWJ0wV5bcVZctaUy80mnIdwe-P8HRGYAm0OyBtVx8EB9_Dxkc",
    ":face-blue-covering-eyes:": "kj3IgbbR6u-mifDkBNWVcdOXC-ut-tiFbDpBMGVeW79c2c54n5vI-HNYCOC6XZ9Bzgupc10",
    ":face-blue-droopy-eyes:": "hGPqMUCiXGt6zuX4dHy0HRZtQ-vZmOY8FM7NOHrJTta3UEJksBKjOcoE6ZUAW9sz7gIF_nk",
    ":face-blue-heart-eyes:": "M9tzKd64_r3hvgpTSgca7K3eBlGuyiqdzzhYPp7ullFAHMgeFoNLA0uQ1dGxj3fXgfcHW4w",
    ":face-blue-question-mark:": "Wx4PMqTwG3f4gtR7J9Go1s8uozzByGWLSXHzrh3166ixaYRinkH_F05lslfsRUsKRvHXrDk",
    ":face-blue-smiling:": "cktIaPxFwnrPwn-alHvnvedHLUJwbHi8HCK3AgbHpphrMAW99qw0bDfxuZagSY5ieE9BBrA",
    ":face-blue-spam-shape:": "hpwvR5UgJtf0bGkUf8Rn-jTlD6DYZ8FPOFY7rhZZL-JHj_7OPDr7XUOesilRPxlf-aW42Zg",
    ":face-blue-star-eyes:": "m_ANavMhp6cQ1HzX0HCTgp_er_yO2UA28JPbi-0HElQgnQ4_q5RUhgwueTpH-st8L3MyTA",
    ":face-blue-three-eyes:": "nSQHitVplLe5uZC404dyAwv1f58S3PN-U_799fvFzq-6b3bv-MwENO-Zs1qQI4oEXCbOJg",
    ":face-blue-wide-eyes:": "2Ht4KImoWDlCddiDQVuzSJwpEb59nZJ576ckfaMh57oqz2pUkkgVTXV8osqUOgFHZdUISJM",
    ":face-fuchsia-flower-shape:": "o9kq4LQ0fE_x8yxj29ZeLFZiUFpHpL_k2OivHbjZbttzgQytU49Y8-VRhkOP18jgH1dQNSVz",
    ":face-fuchsia-poop-shape:": "_xlyzvSimqMzhdhODyqUBLXIGA6F_d5en2bq-AIfc6fc3M7tw2jucuXRIo5igcW3g9VVe3A",
    ":face-fuchsia-tongue-out:": "EURfJZi_heNulV3mfHzXBk8PIs9XmZ9lOOYi5za6wFMCGrps4i2BJX9j-H2gK6LIhW6h7sY",
    ":face-fuchsia-wide-eyes:": "zdcOC1SMmyXJOAddl9DYeEFN9YYcn5mHemJCdRFQMtDuS0V-IyE-5YjNUL1tduX1zs17tQ",
    ":face-green-smiling:": "G061SAfXg2bmG1ZXbJsJzQJpN8qEf_W3f5cb5nwzBYIV58IpPf6H90lElDl85iti3HgoL3o",
    ":face-orange-biting-nails:": "HmsXEgqUogkQOnL5LP_FdPit9Z909RJxby-uYcPxBLNhaPyqPTcGwvGaGPk2hzB_cC0hs_pV",
    ":face-orange-frowning:": "Ar8jaEIxzfiyYmB7ejDOHba2kUMdR37MHn_R39mtxqO5CD4aYGvjDFL22DW_Cka6LKzhGDk",
    ":face-orange-raised-eyebrow:": "JbCfmOgYI-mO17LPw8e_ycqbBGESL8AVP6i7ZsBOVLd3PEpgrfEuJ9rEGpP_unDcqgWSCg",
    ":face-orange-tv-shape:": "EVK0ik6dL5mngojX9I9Juw4iFh053emP0wcUjZH0whC_LabPq-DZxN4Jg-tpMcEVfJ0QpcJ4",
    ":face-pink-drinking-tea:": "WRLIgKpnClgYOZyAwnqP-Edrdxu6_N19qa8gsB9P_6snZJYIMu5YBJX8dlM81YG6H307KA",
    ":face-pink-tears:": "RL5QHCNcO_Mc98SxFEblXZt9FNoh3bIgsjm0Kj8kmeQJWMeTu7JX_NpICJ6KKwKT0oVHhAA",
    ":face-purple-crying:": "g6_km98AfdHbN43gvEuNdZ2I07MmzVpArLwEvNBwwPqpZYzszqhRzU_DXALl11TchX5_xFE",
    ":face-purple-open-box:": "7lJM2sLrozPtNLagPTcN0xlcStWpAuZEmO2f4Ej5kYgSp3woGdq3tWFrTH30S3mD2PyjlQ",
    ":face-purple-rain-drops:": "woHW5Jl2RD0qxijnl_4vx4ZhP0Zp65D4Ve1DM_HrwJW-Kh6bQZoRjesGnEwjde8F4LynrQ",
    ":face-purple-smiling-fangs:": "k1vqi6xoHakGUfa0XuZYWHOv035807ARP-ZLwFmA-_NxENJMxsisb-kUgkSr96fj5baBOZE",
    ":face-purple-smiling-tears:": "MJV1k3J5s0hcUfuo78Y6MKi-apDY5NVDjO9Q7hL8fU4i0cIBgU-cU4rq4sHessJuvuGpDOjJ",
    ":face-purple-sweating:": "tRnrCQtEKlTM9YLPo0vaxq9mDvlT0mhDld2KI7e_nDRbhta3ULKSoPVHZ1-bNlzQRANmH90",
    ":face-purple-wide-eyes:": "5RDrtjmzRQKuVYE_FKPUHiGh7TNtX5eSNe6XzcSytMsHirXYKunxpyAsVacTFMg0jmUGhQ",
    ":face-red-droopy-eyes:": "oih9s26MOYPWC_uL6tgaeOlXSGBv8MMoDrWzBt-80nEiVSL9nClgnuzUAKqkU9_TWygF6CI",
    ":face-red-heart-shape:": "I0Mem9dU_IZ4a9cQPzR0pUJ8bH-882Eg0sDQjBmPcHA6Oq0uXOZcsjPvPbtormx91Ha2eRA",
    ":face-red-smiling-live:": "14Pb--7rVcqnHvM7UlrYnV9Rm4J-uojX1B1kiXYvv1my-eyu77pIoPR5sH28-eNIFyLaQHs",
    ":face-turquoise-covering-eyes:": "H2HNPRO8f4SjMmPNh5fl10okSETW7dLTZtuE4jh9D6pSmaUiLfoZJ2oiY-qWU3Owfm1IsXg",
    ":face-turquoise-drinking-coffee:": "myqoI1MgFUXQr5fuWTC9mz0BCfgf3F8GSDp06o1G7w6pTz48lwARjdG8vj0vMxADvbwA1dA",
    ":face-turquoise-music-note:": "-K6oRITFKVU8V4FedrqXGkV_vTqUufVCQpBpyLK6w3chF4AS1kzT0JVfJxhtlfIAw5jrNco",
    ":face-turquoise-speaker-shape:": "WTFFqm70DuMxSC6ezQ5Zs45GaWD85Xwrd9Sullxt54vErPUKb_o0NJQ4kna5m7rvjbRMgr3A",
    ":finger-red-number-one:": "Hbk0wxBzPTBCDvD_y4qdcHL5_uu7SeOnaT2B7gl9GLB4u8Ecm9OaXCGSMMUBFeNGl5Q3fHJ2",
    ":fish-orange-wide-eyes:": "iQLKgKs7qL3091VHgVgpaezc62uPewy50G_DoI0dMtVGmQEX5pflZrUxWfYGmRfzfUOOgJs",
    ":glasses-purple-yellow-diamond:": "EnDBiuksboKsLkxp_CqMWlTcZtlL77QBkbjz_rLedMSDzrHmy_6k44YWFy2rk4I0LG6K2KI",
    ":goat-turquoise-white-horns:": "jMnX4lu5GnjBRgiPtX5FwFmEyKTlWFrr5voz-Auko35oP0t3-zhPxR3PQMYa-7KhDeDtrv4",
    ":goodvibes:": "2CvFOwgKpL29mW_C51XvaWa7Eixtv-3tD1XvZa1_WemaDDL2AqevKbTZ1rdV0OWcnOZRag",
    ":hand-green-crystal-ball:": "qZfJrWDEmR03FIak7PMNRNpMjNsCnOzD9PqK8mOpAp4Kacn_uXRNJNb99tE_1uyEbvgJReF2",
    ":hand-orange-covering-eyes:": "y8ppa6GcJoRUdw7GwmjDmTAnSkeIkUptZMVQuFmFaTlF_CVIL7YP7hH7hd0TJbd8p9w67IM",
    ":hand-pink-waving:": "KOxdr_z3A5h1Gb7kqnxqOCnbZrBmxI2B_tRQ453BhTWUhYAlpg5ZP8IKEBkcvRoY8grY91Q",
    ":hand-purple-blue-peace:": "-sC8wj6pThd7FNdslEoJlG4nB9SIbrJG3CRGh7-bNV0RVfcrJuwiWHoUZ6UmcVs7sQjxTg4",
    ":hands-yellow-heart-red:": "qWSu2zrgOKLKgt_E-XUP9e30aydT5aF3TnNjvfBL55cTu1clP8Eoh5exN3NDPEVPYmasmoA",
    ":hourglass-purple-sand-orange:": "MFDLjasPt5cuSM_tK5Fnjaz_k08lKHdX_Mf7JkI6awaHriC3rGL7J_wHxyG6PPhJ8CJ6vsQ",
    ":hydrate:": "tpgZgmhX8snKniye36mnrDVfTnlc44EK92EPeZ0m9M2EPizn1vKEGJzNYdp7KQy6iNZlYDc1",
    ":learning:": "ZuBuz8GAQ6IEcQc7CoJL8IEBTYbXEvzhBeqy1AiytmhuAT0VHjpXEjd-A5GfR4zDin1L53Q",
    ":location-yellow-teal-bars:": "YgeWJsRspSlAp3BIS5HMmwtpWtMi8DqLg9fH7DwUZaf5kG4yABfE1mObAvjCh0xKX_HoIR23",
    ":medal-yellow-first-red:": "EEHiiIalCBKuWDPtNOjjvmEZ-KRkf5dlgmhe5rbLn8aZQl-pNz_paq5UjxNhCrI019TWOQ",
    ":octopus-red-waving:": "L9Wo5tLT_lRQX36iZO_fJqLJR4U74J77tJ6Dg-QmPmSC_zhVQ-NodMRc9T0ozwvRXRaT43o",
    ":oops:": "PFoVIqIiFRS3aFf5-bt_tTC0WrDm_ylhF4BKKwgqAASNb7hVgx_adFP-XVhFiJLXdRK0EQ",
    ":penguin-blue-waving-tear:": "p2u7dcfZau4_bMOMtN7Ma8mjHX_43jOjDwITf4U9adT44I-y-PT7ddwPKkfbW6Wx02BTpNoC",
    ":person-blue-eating-spaghetti:": "AXZ8POmCHoxXuBaRxX6-xlT5M-nJZmO1AeUNo0t4o7xxT2Da2oGy347sHpMM8shtUs7Xxh0",
    ":person-blue-holding-pencil:": "TKgph5IHIHL-A3fgkrGzmiNXzxJkibB4QWRcf_kcjIofhwcUK_pWGUFC4xPXoimmne3h8eQ",
    ":person-blue-speaking-microphone:": "FMaw3drKKGyc6dk3DvtHbkJ1Ki2uD0FLqSIiFDyuChc1lWcA9leahX3mCFMBIWviN2o8eyc",
    ":person-blue-wheelchair-race:": "ZepxPGk5TwzrKAP9LUkzmKmEkbaF5OttNyybwok6mJENw3p0lxDXkD1X2_rAwGcUM0L-D04",
    ":person-pink-swaying-hair:": "L8cwo8hEoVhB1k1TopQaeR7oPTn7Ypn5IOae5NACgQT0E9PNYkmuENzVqS7dk2bYRthNAkQ",
    ":person-purple-stage-event:": "YeVVscOyRcDJAhKo2bMwMz_B6127_7lojqafTZECTR9NSEunYO5zEi7R7RqxBD7LYLxfNnXe",
    ":person-turqouise-waving:": "uNSzQ2M106OC1L3VGzrOsGNjopboOv-m1bnZKFGuh0DxcceSpYHhYbuyggcgnYyaF3o-AQ",
    ":person-turquoise-crowd-surf:": "Q0wFvHZ5h54xGSTo-JeGst6InRU3yR6NdBRoyowaqGY66LPzdcrV2t-wBN21kBIdb2TeNA",
    ":person-turquoise-waving-speech:": "gafhCE49PH_9q-PuigZaDdU6zOKD6grfwEh1MM7fYVs7smAS_yhYCBipq8gEiW73E0apKTzi",
    ":person-turquoise-wizard-wand:": "OiZeNvmELg2PQKbT5UCS0xbmsGbqRBSbaRVSsKnRS9gvJPw7AzPp-3ysVffHFbSMqlWKeQ",
    ":person-turquoise-writing-headphones:": "DC4KrwzNkVxLZa2_KbKyjZTUyB9oIvH5JuEWAshsMv9Ctz4lEUVK0yX5PaMsTK3gGS-r9w",
    ":person-yellow-podium-blue:": "N28nFDm82F8kLPAa-jY_OySFsn3Ezs_2Bl5kdxC8Yxau5abkj_XZHYsS3uYKojs8qy8N-9w",
    ":pillow-turquoise-hot-chocolate:": "cAR4cehRxbn6dPbxKIb-7ShDdWnMxbaBqy2CXzBW4aRL3IqXs3rxG0UdS7IU71OEU7LSd20q",
    ":planet-orange-purple-ring:": "xkaLigm3P4_1g4X1JOtkymcC7snuJu_C5YwIFAyQlAXK093X0IUjaSTinMTLKeRZ6280jXg",
    ":popcorn-yellow-striped-smile:": "TW_GktV5uVYviPDtkCRCKRDrGlUc3sJ5OHO81uqdMaaHrIQ5-sXXwJfDI3FKPyv4xtGpOlg",
    ":rocket-red-countdown-liftoff:": "lQZFYAeWe5-SJ_fz6dCAFYz1MjBnEek8DvioGxhlj395UFTSSHqYAmfhJN2i0rz3fDD5DQ",
    ":sanitizer:": "EJ_8vc4Gl-WxCWBurHwwWROAHrPzxgePodoNfkRY1U_I8L1O2zlqf7-wfUtTeyzq2qHNnocZ",
    ":shelterin:": "gjC5x98J4BoVSEPfFJaoLtc4tSBGSEdIlfL2FV4iJG9uGNykDP9oJC_QxAuBTJy6dakPxVeC",
    ":socialdist:": "igBNi55-TACUi1xQkqMAor-IEXmt8He56K7pDTG5XoTsbM-rVswNzUfC5iwnfrpunWihrg",
    ":stayhome:": "_1FGHypiub51kuTiNBX1a0H3NyFih3TnHX7bHU06j_ajTzT0OQfMLl9RI1SiQoxtgA2Grg",
    ":stopwatch-blue-hand-timer:": "DCvefDAiskRfACgolTlvV1kMfiZVcG50UrmpnRrg3k0udFWG2Uo9zFMaJrJMSJYwcx6fMgk",
    ":takeout:": "FizHI5IYMoNql9XeP7TV3E0ffOaNKTUSXbjtJe90e1OUODJfZbWU37VqBbTh-vpyFHlFIS0",
    ":text-green-game-over:": "cr36FHhSiMAJUSpO9XzjbOgxhtrdJNTVJUlMJeOOfLOFzKleAKT2SEkZwbqihBqfTXYCIg",
    ":text-yellow-goal:": "tnHp8rHjXecGbGrWNcs7xss_aVReaYE6H-QWRCXYg_aaYszHXnbP_pVADnibUiimspLvgX0L",
    ":thanksdoc:": "bUnO_VwXW2hDf-Da8D64KKv6nBJDYUBuo13RrOg141g2da8pi9-KClJYlUDuqIwyPBfvOO8",
    ":trophy-yellow-smiling:": "7tf3A_D48gBg9g2N0Rm6HWs2aqzshHU4CuVubTXVxh1BP7YDBRC6pLBoC-ibvr-zCl_Lgg",
    ":videocall:": "k5v_oxUzRWmTOXP0V6WJver6xdS1lyHMPcMTfxn23Md6rmixoR5RZUusFbZi1uZwjF__pv4",
    ":virtualhug:": "U1TjOZlqtS58NGqQhE8VWDptPSrmJNkrbVRp_8jI4f84QqIGflq2Ibu7YmuOg5MmVYnpevc",
    ":volcano-green-lava-orange:": "_IWOdMxapt6IBY5Cb6LFVkA3J77dGQ7P2fuvYYv1-ahigpVfBvkubOuGLSCyFJ7jvis-X8I",
    ":washhands:": "qXUeUW0KpKBc9Z3AqUqr_0B7HbW1unAv4qmt7-LJGUK_gsFBIaHISWJNt4n3yvmAnQNZHE-u",
    ":whistle-red-blow:": "DBu1ZfPJTnX9S1RyKKdBY-X_CEmj7eF6Uzl71j5jVBz5y4k9JcKnoiFtImAbeu4u8M2X8tU",
    ":yougotthis:": "s3uOe4lUx3iPIt1h901SlMp_sKCTp3oOVj1JV8izBw_vDVLxFqk5dq-3NX-nK_gnUwVEXld3",
    ":yt:": "IkpeJf1g9Lq0WNjvSa4XFq4LVNZ9IP5FKW8yywXb12djo1OGdJtziejNASITyq4L0itkMNw"
});

function youtubeBuiltInUrl(shortcode) {
    const id = Object.prototype.hasOwnProperty.call(
        youtubeBuiltInEmoteIds, shortcode
    ) ? youtubeBuiltInEmoteIds[shortcode] : '';

    return id ? 'https://yt3.ggpht.com/' + id + '=s48-c' : '';
}

/* ===== LOCAL MEMBERSHIP EMOTES ===== */

let youtubeEmotes = Object.create(null);
const youtubeBodies = new WeakMap();

/* ===== EMOTE STYLING ===== */

const emoteStyle = document.createElement('style');

emoteStyle.textContent = `
    .message .rc-emote {
        display: inline-block;
        height: 28px;
        width: auto;
        max-width: 84px;
        object-fit: contain;
        vertical-align: middle;
        margin: 0 1px;
    }
`;

document.head.append(emoteStyle);

/* ===== CREATE EMOTE IMAGE ===== */

function addEmote(body, url, text, staticFallback = '') {

    const img = document.createElement('img');

    img.className = 'rc-emote';
    img.alt = text;
    img.title = text;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';

    img.onerror = () => {
        if (staticFallback) {
            img.src = staticFallback;
            staticFallback = '';
        } else {
            img.replaceWith(document.createTextNode(text));
        }
    };

    img.src = url;
    body.append(img);
}

/* ===== RENDER YOUTUBE EMOTES ===== */

function renderYouTube(body, text) {

    body.replaceChildren();

    for (const part of text.split(/(:[A-Za-z0-9_-]+:)/g)) {

        if (!part) continue;

        const filename = youtubeEmotes[part];

        // Local membership emotes take priority.
        if (
            typeof filename === 'string' &&
            /^[A-Za-z0-9_-]+\.(png|webp|gif|jpe?g)$/i.test(filename)
        ) {
            addEmote(
                body,
                '/static/emotes/' + encodeURIComponent(filename),
                part,
                youtubeBuiltInUrl(part)
            );
        }

        // YouTube exclusive graphical emotes.
        else if (youtubeBuiltInUrl(part)) {
            addEmote(body, youtubeBuiltInUrl(part), part);
        }

        // Ordinary text and Unicode emojis.
        else {
            body.append(document.createTextNode(part));
        }
    }
}

/* ===== RENDER TWITCH EMOTES ===== */

function renderTwitch(body, msg) {

    const fragments = msg.fragments;

    if (!Array.isArray(fragments) || fragments.length === 0) {
        body.textContent = msg.text;
        return;
    }

    for (const part of fragments) {

        const text = typeof part.text === 'string' ? part.text : '';
        const id = part.emoteId;

        if (
            typeof id === 'string' &&
            /^[A-Za-z0-9_-]+$/.test(id)
        ) {
            const base =
                'https://static-cdn.jtvnw.net/emoticons/v2/' +
                encodeURIComponent(id) + '/';

            const still = base + 'static/dark/2.0';

            if (part.animated) {
                addEmote(
                    body,
                    base + 'animated/dark/2.0',
                    text,
                    still
                );
            } else {
                addEmote(body, still, text);
            }
        } else {
            body.append(document.createTextNode(text));
        }
    }
}

/* ===== LOAD LOCAL YOUTUBE EMOTES ===== */

fetch('/emote-map', { cache: 'no-store' })
    .then(response => {
        if (!response.ok)
            throw new Error('Emote map unavailable');

        return response.json();
    })

    .then(map => {
        if (!map || typeof map !== 'object' || Array.isArray(map))
            return;

        youtubeEmotes = Object.assign(Object.create(null), map);

        for (const card of chat.children) {
            const body = card.querySelector('.message');

            if (body && youtubeBodies.has(body)) {
                renderYouTube(body, youtubeBodies.get(body));
            }
        }

        trimMessages();
    })

    .catch(() => {
        // Unknown or missing emotes remain as text.
    });

/* ===== CHAT MODERATION ===== */

function applyModeration(msg) {

    for (const card of Array.from(chat.children)) {

        if (card.dataset.source !== msg.source)
            continue;

        if (
            msg.action === 'clear' ||

            (msg.action === 'delete' &&
             card.dataset.id === msg.target) ||

            (msg.action === 'clear_user' &&
             card.dataset.authorId === msg.target)
        ) {
            card.remove();
        }
    }
}

/* ===== RECEIVE CHAT MESSAGES ===== */

stream.onmessage = ({ data }) => {

    const msg = JSON.parse(data);

    if (msg.seq <= last) return;
    last = msg.seq;

    if (!['youtube', 'twitch'].includes(msg.source))
        return;

    /* ===== DELETED MESSAGES ===== */

    if (
        ['delete', 'clear_user', 'clear'].includes(msg.action)
    ) {
        applyModeration(msg);
        return;
    }

    if (msg.action && msg.action !== 'message')
        return;

    /* ===== DUPLICATE STREAMLABS FILTER ===== */

    const botName = msg.name
        .trim()
        .toLowerCase()
        .replace(/^@/, '');

    if (botNames.has(botName)) {

        const key = msg.text
            .trim()
            .replace(/\s+/g, ' ')
            .toLowerCase();

        const now = Date.now();

        for (const [text, entry] of recentBotMessages) {
            if (now - entry.time >= duplicateWindow) {
                recentBotMessages.delete(text);
            }
        }

        const previous = recentBotMessages.get(key);

        if (previous && previous.source !== msg.source)
            return;

        recentBotMessages.set(key, {
            source: msg.source,
            time: now
        });
    }

    /* ===== CREATE CHAT CARD ===== */

    const card = document.createElement('article');

    card.className = 'card' + (msg.paid ? ' paid' : '');

    card.dataset.source = msg.source;
    card.dataset.id = msg.id || '';
    card.dataset.authorId = msg.authorId || '';

    const header = document.createElement('header');

    /* ===== PLATFORM LOGOS ===== */

    const icon = document.createElement('span');

    icon.className = 'platform ' + msg.source;

    if (msg.source === 'youtube') {
        icon.textContent = '▶';
    } else {
        icon.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                width="14"
                height="14">
                <path fill="white"
                    d="M11.571 4.714h1.715v5.143h-1.715zm4.715 0H18v5.143h-1.714zM6 0 1.714 4.286v15.428h5.143V24l4.286-4.286h3.428l7.715-7.714V0zm14.571 11.143-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/>
            </svg>`;
    }

    icon.title = msg.source;

    /* ===== AUTHOR NAME ===== */

    const name = document.createElement('span');

    name.className = 'name';
    name.textContent = msg.name;

    header.append(icon, name);

    /* ===== MESSAGE BODY ===== */

    const body = document.createElement('div');

    body.className = 'message';

    if (msg.source === 'twitch') {
        renderTwitch(body, msg);
    } else {
        youtubeBodies.set(body, msg.text);
        renderYouTube(body, msg.text);
    }

    card.append(header, body);
    chat.append(card);

    trimMessages();
};

/* ===== HANDLE WINDOW RESIZING ===== */

window.addEventListener('resize', trimMessages);

/* ===== AUTOMATIC RECONNECTION ===== */

stream.onerror = () => {
    last = 0;
    chat.replaceChildren();
    recentBotMessages.clear();
};