\version "2.25.12"
% automatically converted by musicxml2ly from xml_score.musicxml


%% additional definitions required by the score:
conBravura = #(make-dynamic-script "con bravura")
conForza = #(make-dynamic-script "con forza")
crescTxt = #(make-dynamic-script "cresc.")
dimTxt = #(make-dynamic-script "dim.")
legatoTxt = #(make-dynamic-script "legato")
pLegatissimo = #(make-dynamic-script "p legatissimo")
pocoCresc = #(make-dynamic-script "poco cresc.")
sempreLegato = #(make-dynamic-script "sempre legato")
sempreP = #(make-dynamic-script "sempre p")





PartPOneVoiceOne =  \relative b {
    \clef "treble" \time 2/4 \key e \major \partial 8 \tempo
    "Lento, ma non troppo" 8=100 \stemUp b8 ( _\p ^\legatoTxt | % 1
    \stemUp e8 \stemUp dis16 \stemUp e16 ) \stemUp fis4 ( ~ | % 2
    \stemUp fis16 \stemUp gis16 \stemUp gis16 \stemUp fis16 ) \stemUp <e
        gis>4 ( ~ | % 3
    \stemUp gis16 \stemUp a16 \stemUp a16 \stemUp gis16 ) \stemUp cis8.
    ( \stemUp b16  | % 4
    \stemUp a16 \stemUp gis16 \stemUp dis16 \stemUp e16 ) \stemUp fis4 (
    ~ -> | % 5
    \stemUp fis16 \stemUp gis16 \stemUp gis16 \stemUp fis16 \stemUp e4 )
    -> | % 6
    \stemUp gis16 ( _\< \stemUp a16 \stemUp fis16 \stemUp gis16 \stemUp
    a16 _\! _\crescTxt \stemUp b16 \stemUp gis16 \stemUp a16 | % 7
    \stemUp cis8 ) \stemUp fis,4 ( -> \acciaccatura { \stemUp ais8 }
    \stemUp gis16 ) ( -> \stemUp fis16 ) ~  | % 8
    \stemUp fis8 \acciaccatura { \stemUp ais8 ( } \stemUp gis16 )
    \stemUp fis16 \stemUp <dis b'>4 -> ^\markup{ \small\italic {ten.} }
    _\markup{ \bold\italic {riten.} } | % 9
    \stemUp <e gis>8 ( ^\markup{ \bold\italic {a tempo} } _\p \stemUp
    dis16 \stemUp e16 ) \stemUp fis4 ( ~ | \barNumberCheck #10
    \stemUp fis16 \stemUp gis16 \stemUp gis16 \stemUp fis16 ) \stemUp <e
        gis>4 ( -> ~  | % 11
    \stemUp gis16 \stemUp a16 \stemUp a16 \stemUp gis16 ) \stemUp cis8.
    ( \stemUp b16 | % 12
    \stemUp a16 \stemUp gis16 \stemUp dis16 \stemUp e16 ) \stemUp fis4 (
    ~ -> | % 13
    \stemUp fis16 \stemUp gis16 \stemUp gis16 \stemUp fis16 \stemUp e4 )
    -> | % 14
    \stemUp b'16 ( _\crescTxt \stemUp cis16 ) \stemUp cis16 ( \stemUp b16
    ) \stemUp a16 ( \stemUp b16 \stemUp gis16 \stemUp a16 )  | % 15
    \stemUp dis16 ( _\markup{ \bold\italic {stretto} } \stemUp e16 )
    \stemUp e16 ( \stemUp dis16 ) \stemUp cis16 ( _\crescTxt \stemUp dis16
    \stemUp bis16 \stemUp cis16 ) | % 16
    \stemDown <e, ais e'>16 ( -. ^\conForza \stemDown <fis ais fis'>16
    -. \stemDown <dis ais' dis>16 -. _\markup{ \bold\italic {ritenuto} }
    \stemDown <e ais e'>16 -. \stemDown <fis ais fis'>16 -. \stemDown
    <gis ais gis'>16 -. \stemDown <e ais e'>16 -. \stemDown <fis ais
        fis'>16 ) -. | % 17
    \stemUp <e' gis>4 ~ _\ff ^\markup{ \bold\italic {a tempo} }
    ^\markup{ \small\italic {ten.} } \stemUp gis16 ( \stemUp fis16
    \stemUp e16 \stemUp cis16 | % 18
    \stemUp dis4 ) ^\markup{ \small\italic {ten.} } _\sempreLegato
    \stemUp e16 ( \stemUp dis16 \stemUp cis16 \stemUp gis16  | % 19
    \stemUp b4 ) ^\markup{ \small\italic {ten.} } \stemUp cis16 ( _\dimTxt
    \stemUp b16 \stemUp a16 \stemUp e16 | \barNumberCheck #20
    \once \omit TupletBracket
    \once \omit TupletNumber
    \times 8/10  {
        \stemUp gis2 ~ \stemUp gis16 \stemUp fis16 }
     | % 21
    \stemUp e4 ) \stemDown <gis e'>16 ( -> _\p ^\markup{ \bold\italic
        {poco più animato} } \stemDown <fis dis'>16 \stemDown <gis e'>16
    \stemDown <dis b'>16 | % 22
    \stemUp <fis dis'>16 \stemUp <e cis'>16 \stemUp <fis dis'>16 \stemUp
    <dis gis>16 \stemUp b'16 \stemUp ais16 \stemUp cis8 | % 23
    \acciaccatura { \stemUp ais8 } \stemUp <e gis>16 ) \stemUp <dis fis>16
    \acciaccatura { \stemUp ais'8 ( } \stemUp <e gis>16 ) \stemUp <dis
        fis>16 \stemDown <gis e'>16 ( \stemDown <fis dis'>16 \stemDown
    <gis e'>16 \stemDown <dis b'>16 | % 24
    \stemUp <fis dis'>16 \stemUp <e cis'>16 \stemUp <fis dis'>16 \stemUp
    <dis gis>16 \stemUp b'16 \stemUp ais16 \stemUp cis8  | % 25
    \acciaccatura { \stemUp ais8 } \stemUp <e gis>16 ) \stemUp <dis fis>16
    \acciaccatura { \stemUp ais'8 ( } \stemUp <e gis>16 ) \stemUp <dis
        fis>16 \stemDown <a' fis'>16 ( _\> \stemDown <gis e'>16
    \stemDown <a fis'>16 \stemDown <e cis'>16 _\! | % 26
    \stemDown <gis e'>16 \stemDown <fis dis'>16 \stemDown <gis e'>16
    \stemDown <e ais>16 \stemUp cis'16 \stemUp bis16 \stemUp dis8 | % 27
    \acciaccatura { \stemUp b8 } \stemUp <fis a>16 ) _\< \stemUp <e gis>16
    \acciaccatura { \stemUp b'8 ( } \stemUp <fis a>16 ) \stemUp <e gis>16
    _\! \stemDown <a fis'>16 ( \stemDown <gis e'>16 \stemDown <a fis'>16
    \stemDown <e cis'>16  | % 28
    \stemUp <gis e'>16 \stemUp <fis dis'>16 \stemUp <gis e'>16 \stemUp
    <e ais>16 \stemUp cis'16 \stemUp bis16 \stemUp dis8 | % 29
    \acciaccatura { \stemUp b8 } \stemUp <fis a>16 ) _\> \stemUp <e gis>16
    \acciaccatura { \stemUp b'8 ( } \stemUp <fis a>16 ) \stemUp <e gis>16
    _\! \acciaccatura { \stemUp b'8 ( } \stemUp <fis a>16 ) _\crescTxt
    \stemUp <e gis>16 \stemUp <fis a>16 \stemUp <gis b>16 |
    \barNumberCheck #30
    \stemUp <a cis>8. ( _\f \stemUp <a cis>16 \stemUp <gis b>8. \stemUp
    <gis b>16 )  | % 31
    \stemUp <a c>8. ( _\p \stemUp <a c>16 \stemUp <gis b>8. \stemUp <gis
        b>16 ) | % 32
    \stemUp <cis, e b' cis>16 -. -! _\f \stemDown <cis' e>16 ( _\p _\<
    \stemDown <g b>16 ) \stemUp <b cis>16 ( \stemUp <e g>16 ) \stemDown
    <g b>16 ( \stemDown <cis, e>16 ) s8 \stemDown <cis' e>16 ( \stemDown
    <g b>16 ) \stemUp <b cis>16 ( \stemUp <e g>16 ) _\! _\sf \stemDown
    <ais,, g'>16 ( -. _\f _\> \stemDown <ais fis'>16 -. \stemDown <ais
        e'>16 ) -. _\!  | % 34
    \stemUp <b dis>8. ( _\f \stemUp <b dis>16 \stemUp <ais cis>8.
    \stemUp <ais cis>16 ) | % 35
    \stemUp <b d>8. ( _\p \stemUp <b d>16 \stemUp <ais cis>8. \stemUp
    <ais cis>16 ) | % 36
    \stemUp <dis, fis cis' dis>16 -. -! _\f \stemDown <dis' fis>16 ( _\p
    _\< \stemDown <a cis>16 ) \stemUp <cis dis>16 ( \stemUp <fis a>16 )
    \stemDown <a cis>16 ( \stemDown <dis, fis>16 ) s16  s16
    \stemDown <dis' fis>16 ( \stemDown <a cis>16 ) \stemUp <cis dis>16 (
    \stemUp <fis a>16 ) _\! _\sf \stemDown <bis,, a'>16 ( -. _\f _\>
    \stemDown <bis gis'>16 -. \stemDown <bis fis'>16 ) -. _\! | % 38
    \stemDown <b eis>16 -. \stemDown <gis d'>16 ( _\p \stemDown <g cis>16
    \stemDown <c fis>16 \stemDown <b eis>16 \stemDown <e ais>16
    \stemDown <dis a'>16 \stemDown <gis d'>16  | % 39
    \stemDown <g cis>16 ) -. _\sf \stemDown <g, cis>16 ( _\p _\<
    \stemDown <fis c'>16 \stemDown <b f'>16 \stemDown <ais e'>16
    \stemDown <dis a'>16 \stemDown <d gis>16 \stemDown <g cis>16 _\! |
    \barNumberCheck #40
    \stemDown <fis c'>16 ) -. _\sf \stemDown <fis, c'>16 ( _\p \stemDown
    <f b>16 _\< \stemDown <ais e'>16 \stemDown <a dis>16 \stemDown <d
        gis>16 \stemDown <cis g'>16 \stemDown <fis c'>16  | % 41
    \stemDown <f b>16 \stemDown <ais e'>16 \stemDown <a dis>16 \ottava
    #1 \stemDown <d gis>16 \stemDown <cis g'>16 \stemDown <fis c'>16
    \stemDown <eis b'>16 \stemDown <ais e'>16 _\! | % 42
    \stemDown <b dis>16 ) -. _\ff \stemDown <dis, b'>16 ( \stemDown <a
        fis'>16 ) \ottava #0 r8 \stemUp <dis,, b'>16 ( \stemUp <a fis'>16
    ) r16  | % 43
    r16 \stemUp <a e' fis a>16 \stemUp <b e fis b>16 \stemUp <c e fis
        c'>16 \stemUp <b e fis b>16 _\conForza \stemUp <a e' fis a>16
    \stemUp <b e fis b>16 \stemUp <c e fis c'>16 | % 44
    \stemUp <b dis fis b>16 -. -! \ottava #1 \stemDown <a''' dis>16 (
    \stemDown <dis, b'>16 ) \ottava #0 r8 \stemUp <a, dis>16 ( \stemUp
    <dis, b'>16 ) r16  | % 45
    r16 \stemUp <a e' fis a>16 _\conForza \stemUp <b e fis b>16 \stemUp
    <c e fis c'>16 \stemUp <b e fis b>16 \stemUp <a e' fis a>16 \stemUp
    <b e fis b>16 \stemUp <fis' c' e fis>16 | % 46
    \stemUp <fis b dis fis>16 -. -! _\f \stemDown <d'' b'>16 ( _\conBravura \stemDown <gis, f'>16 ) \stemDown <f d'>16 ( \stemDown <b
        gis'>16 ) \stemDown <c a'>16 ( \stemDown <fis, dis'>16 )
    \stemDown <dis c'>16 (  | % 47
    \stemDown <a' fis'>16 ) \stemDown <c a'>16 ( \stemDown <fis, dis'>16
    ) \stemDown <f d'>16 ( \stemDown <b gis'>16 ) \stemDown <ais g'>16 (
    \stemDown <e cis'>16 ) \stemDown <dis c'>16 ( | % 48
    \stemDown <a' fis'>16 ) \stemDown <c a'>16 ( \stemDown <fis, dis'>16
    ) \stemDown <dis c'>16 ( \stemDown <a' fis'>16 ) \stemDown <b gis'>16
    ( \stemDown <f d'>16 ) \stemDown <d b'>16 ( | % 49
    \stemDown <gis f'>16 ) \stemDown <b gis'>16 ( \stemDown <f d'>16 )
    \stemDown <e cis'>16 ( \stemDown <ais g'>16 ) \stemDown <a fis'>16 (
    \stemDown <dis, c'>16 ) \stemDown <d b'>16 (  |
    \barNumberCheck #50
    \stemDown <gis f'>16 ) \stemDown <b gis'>16 ( \stemDown <f d'>16 )
    \stemDown <d b'>16 ( \stemDown <gis f'>16 ) \stemDown <a fis'>16 (
    \stemDown <dis, c'>16 ) \stemDown <c a'>16 ( | % 51
    \stemDown <fis dis'>16 ) \stemDown <a fis'>16 ( _\markup{
        \bold\italic {cresc. e stretto} } \stemDown <dis, c'>16 )
    \stemDown <d b'>16 ( \stemDown <gis f'>16 ) \stemDown <g e'>16 (
    \stemDown <cis, ais'>16 ) \stemDown <c a'>16 (  | % 52
    \stemDown <fis dis'>16 ) \stemDown <f d'>16 ( \stemDown <b, gis'>16
    ) \stemDown <ais g'>16 ( \stemDown <e' cis'>16 ) \stemDown <ais, g'>16
    ( \stemDown <e' cis'>16 ) \stemDown <ais, g'>16 ( | % 53
    \stemDown <e' c'>16 ) \stemDown <ais, fis'>16 ( _\markup{
        \bold\italic {riten.} } \stemDown <e' c'>16 ) \stemDown <ais,
        fis'>16 ( \stemDown <e' c'>16 ) \stemDown <a, fis'>16 ( _\crescTxt
    \stemDown <e' c'>16 ) \stemDown <a, fis'>16 ( | % 54
    \stemDown <dis b'>16 ) r16 \stemUp b16 ( _\pLegatissimo ^\markup{
        \bold\italic {tempo} } \stemUp gis16 \stemUp b16 \stemUp a16
    \stemUp fis8 ) ~ ->  | % 55
    \stemUp fis8 \stemUp b16 ( \stemUp gis16 \stemUp b16 \stemUp a16
    \stemUp fis8 ) ~ -> | % 56
    \stemUp fis8 \stemUp gis16 ( \stemUp fis16 \stemUp fis16 \stemUp e16
    \stemUp cis8 ) -> | % 57
    \stemUp e16 ( \stemUp dis16 \stemUp gis16 -> \stemUp fis16 \stemUp
    fis16 \stemUp e16 \stemUp cis8 ) ->  | % 58
    \stemUp e16 ( \stemUp dis8 -> \stemUp cis16 ) \stemUp e16 ( _\dimTxt
    \stemUp dis8 -> \stemUp cis16 ) | % 59
    \stemUp e16 ( \stemUp dis8 -> \stemUp cis16 ) \stemUp e16 ( \stemUp
    dis8 -> \stemUp cis16 ) | \barNumberCheck #60
    \stemUp e16 \stemUp <b dis>16 \stemUp <fis e'>16 \stemUp <b dis>16
    \stemUp <fis e'>16 ^\markup{ \bold\italic {smorzando e rallent.} }
    \stemUp <cis' dis>16 \stemUp <fis, e'>16 \stemUp <cis' dis>16
     | % 61
    \stemUp <fis, e'>16 \stemUp <a dis>16 \stemUp <fis e'>16 \stemUp <a
        dis>16 \stemUp <fis e'>16 \stemUp <b dis>16 \stemUp <fis cis'>16
    \stemUp <b dis>16 | % 62
    \stemUp e8 ( _\p ^\markup{ \bold\italic {tempo I} } \stemUp dis16
    \stemUp e16 ) \stemUp fis4 ( ~ | % 63
    \stemUp fis16 \stemUp gis16 \stemUp gis16 \stemUp fis16 ) \stemUp <e
        gis>4 ( ~  | % 64
    \stemUp gis16 _\< \stemUp a16 \stemUp a16 \stemUp gis16 ) _\!
    \stemUp cis8. ( -> _\> \stemUp b16 _\! | % 65
    \stemUp a16 \stemUp gis16 \stemUp dis16 \stemUp e16 ) \stemUp fis4 (
    ~ -> | % 66
    \stemUp fis16 \stemUp gis16 \stemUp gis16 \stemUp fis16 \stemUp e4 )
    -> | % 67
    \stemUp b'16 ( \stemUp cis16 ) \stemUp cis16 ( \stemUp b16 ) \stemUp
    a16 ( \stemUp b16 \stemUp gis16 \stemUp a16 )  | % 68
    \stemUp dis16 ( _\markup{ \bold\italic {cresc. e stretto} } \stemUp
    e16 ) \stemUp e16 ( \stemUp dis16 ) \stemUp cis16 ( \stemUp dis16
    \stemUp bis16 \stemUp cis16 ) | % 69
    \stemDown <e, ais e'>16 ( -. _\< \stemDown <fis ais fis'>16 -.
    \stemDown <dis ais' dis>16 -. _\markup{ \bold\italic {ritenuto} }
    \stemDown <e ais e'>16 -. _\! \stemDown <fis ais fis'>16 -. _\crescTxt
    \stemDown <gis ais gis'>16 -. \stemDown <e ais e'>16 -. \stemDown
    <fis ais fis'>16 ) -. | \barNumberCheck #70
    \stemUp <e' gis>4 ~ _\f ^\markup{ \bold\italic {a tempo} } \stemUp
    gis16 ( _\> \stemUp fis16 \stemUp e16 \stemUp cis16 _\! | % 71
    \stemUp dis4 ) \stemUp e16 ( _\dimTxt \stemUp dis16 \stemUp cis16
    \stemUp gis16  | % 72
    \stemUp b4 ) -> \stemUp cis16 ( \stemUp b16 \stemUp a16 \stemUp e16
    | % 73
    \stemUp gis4 ) ~ _\pp \stemUp gis16 \stemUp fis16 ( \stemUp e16
    \stemUp c16 | % 74
    \stemUp gis'4 ) ~ \stemUp gis16 \stemUp fis16 ( \stemUp e16 \stemUp
    c16  | % 75
    \stemUp gis'2 ) ~ | % 76
    \stemUp gis4 ~ _\markup{ \bold\italic {smorz.} } \stemUp gis16 (
    \stemUp fis16 -. \stemUp e16 -. \stemUp b16 -. | % 77
    \stemUp <gis e'>2 ) ^\fermata \bar "|."
    }

PartPOneVoiceFive =  \relative e, {
    \clef "bass" \time 2/4 \key e \major \partial 8 r8 | % 1
    \stemUp e16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8 \stemUp
    b16 | % 2
    \stemUp b,16 \stemUp b'8 \stemUp b16 \stemUp e,16 \stemUp b'8
    \stemUp b16 | % 3
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16  | % 4
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16 | % 5
    \stemUp b,16 \stemUp b'8 \stemUp b16 \stemUp e,16 \stemUp b'8
    \stemUp b16 | % 6
    \stemUp e,16 \stemUp e'8 \stemUp e16 \stemUp a,16 \stemUp e'8
    \stemUp e16 | % 7
    \stemUp a,16 \stemUp fis'8 \stemUp fis16 \stemUp b,16 \stemUp fis'8
    \stemUp fis16  | % 8
    \stemUp cis16 \stemUp fis8 \stemUp fis16 \stemUp b,16 \stemUp fis'8
    \stemUp fis16 | % 9
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16 | \barNumberCheck #10
    \stemUp b,16 \stemUp b'8 \stemUp b16 \stemUp e,16 \stemUp b'8
    \stemUp b16  | % 11
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16 | % 12
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16 | % 13
    \stemUp b,16 \stemUp b'8 \stemUp b16 \stemUp e,16 \stemUp b'8
    \stemUp b16 | % 14
    \stemUp e,16 \stemUp e'8 -> \stemUp e16 \stemUp a,16 \stemUp e'8 ->
    \stemUp e16  | % 15
    \stemUp gis,16 \stemUp gis'8 \stemUp gis16 \stemUp cis,16 \stemUp
    gis'8 \stemUp gis16 | % 16
    \stemDown <cis, e fis ais>16 \stemDown <cis e fis ais>16 \stemDown
    <cis e fis ais>16 \stemDown <cis e fis ais>16 \stemDown <c e fis
        ais>16 \stemDown <c e fis ais>16 \stemDown <c e fis ais>16
    \stemDown <c e fis ais>16 | % 17
    \stemDown <b e gis b>2 | % 18
    \stemDown fis'16 \stemDown b16 \stemDown b,16 \stemDown b'16
    \stemDown cis,16 \stemDown gis'16 \stemDown gis,16 \stemDown gis'16
     | % 19
    \stemUp dis16 \stemUp gis16 \stemUp gis,16 \stemUp gis'16 \stemUp a,16
    \stemUp e'16 \stemUp e,16 \stemUp e'16 | \barNumberCheck #20
    \stemUp b16 \stemUp e16 \stemUp e,16 \stemUp e'16 \stemUp b16
    \stemUp e16 \stemUp e,16 \stemUp b'16 ~  | % 21
    \stemUp <b e>4 r4 | % 22
    \stemDown fis16 -. \stemDown ais'16 -. \stemDown fis,16 -. \stemDown
    b'16 -. \stemDown fis,16 -. \stemDown cis''16 ( \stemDown b16
    \stemDown ais16 ) | % 23
    \stemUp b,16 ( \stemUp fis'16 \stemUp b16 ) r16 r4 | % 24
    \stemDown fis,16 -. \stemDown ais'16 -. \stemDown fis,16 -.
    \stemDown b'16 -. \stemDown fis,16 -. \stemDown cis''16 ( \stemDown
    b16 \stemDown ais16 )  | % 25
    \stemUp b,16 ( \stemUp fis'16 \stemUp b16 ) r16 r4 | % 26
    \stemDown gis,16 -. \stemDown bis'16 -. \stemDown gis,16 -.
    \stemDown cis'16 -. \stemDown gis,16 -. \stemDown dis''16 (
    \stemDown cis16 \stemDown bis16 ) | % 27
    \stemDown cis,16 ( \stemDown gis'16 \stemDown cis16 ) r16 r4 
    | % 28
    \stemDown gis,16 -. \stemDown bis'16 -. \stemDown gis,16 -.
    \stemDown cis'16 -. \stemDown gis,16 -. \stemDown dis''16 (
    \stemDown cis16 \stemDown bis16 ) | % 29
    \stemDown cis,16 ( \stemDown gis'16 \stemDown cis16 ) \stemDown cis,16
    -. \stemDown b16 -. \stemDown d'16 -. \stemDown e,16 -. \stemDown b16
    -. | \barNumberCheck #30
    b16 \rest \stemUp e16 -> \stemUp e8. \stemUp e16 -> \stemUp e8
     | % 31
    b16 \rest \stemUp e16 \stemUp e8. \stemUp e16 \stemUp e8 | % 32
    \stemDown <g, g'>16 -. -! \stemDown <g' b>16 ( \stemDown <cis e>16 )
    \clef "treble" \stemUp <e g>16 ( \stemUp <b cis>16 ) \stemUp <cis e>16
    ( \stemUp <g' b>16 ) s8 \stemDown <g b>16 ( \stemDown <cis e>16 )
    \stemUp <e g>16 ( \stemUp <b cis>16 ) \clef "bass" \stemDown <fis,
        cis' e>16 ( -. \stemDown <fis cis' e>16 -. \stemDown <fis cis'
        e>16 ) -.  s16 \stemUp fis16 -> \stemUp fis8. \stemUp
    fis16 -> \stemUp fis8 | % 35
    b,16 \rest \stemUp fis'16 \stemUp fis8. \stemUp fis16 \stemUp fis8 | % 36
    \stemDown <a, a'>16 -. -! \stemDown <a' cis>16 ( \stemDown <dis fis>16
    ) \clef "treble" \stemUp <fis a>16 ( \stemUp <cis dis>16 ) \stemUp
    <dis fis>16 ( \stemUp <a' cis>16 ) s16  s16 \stemDown <a cis>16
    ( \stemDown <dis fis>16 ) \stemUp <fis a>16 ( \stemUp <cis dis>16 )
    \clef "bass" \stemDown <gis, dis' fis>16 ( -. \stemDown <gis dis'
        fis>16 -. \stemDown <gis dis' fis>16 ) -. | % 38
    \stemDown <gis d' eis>16 -. \stemDown <f b>16 ( \stemDown <e ais>16
    ^\< \stemDown <dis a'>16 \stemDown <d gis>16 \stemDown <cis g'>16
    \stemDown <c fis>16 \stemDown <b f'>16 ^\!  | % 39
    \stemUp <ais e'>16 ) -. \stemDown <e' ais>16 ( \stemDown <dis a'>16
    \stemDown <d gis>16 \stemDown <cis g'>16 \stemDown <c fis>16
    \stemDown <b f'>16 \stemDown <ais e'>16 | \barNumberCheck #40
    \stemUp <a dis>16 ) -. \stemDown <dis a'>16 ( \stemDown <d gis>16
    \stemDown <cis g'>16 \stemDown <c fis>16 \stemDown <b f'>16
    \stemDown <ais e'>16 \stemDown <a dis>16  | % 41
    \stemUp <gis d'>16 \stemUp <g cis>16 \stemUp <fis c'>16 \stemUp <f
        b>16 \stemUp <e ais>16 \stemUp <dis a'>16 \stemUp <d gis>16
    \stemUp <cis fis>16 | % 42
    \stemUp <b fis'>16 ) -. r8 \clef "treble" \stemDown <dis''' b'>16
    \stemDown <a fis'>16 r8 \clef "bass" \stemDown <dis,, b'>16 ( 
    | % 43
    \stemDown <a fis'>16 ) ^\< \stemUp <c, c'>16 \stemUp <b b'>16
    \stemUp <a a'>16 ^\! \stemUp <b b'>16 \stemUp <c c'>16 \stemUp <b
        b'>16 \stemUp <a a'>16 | % 44
    \stemUp <b b'>16 -. -! r8 \clef "treble" \stemDown <fis'''' dis'>16
    ( \stemDown <b, a'>16 ) r8 \clef "bass" \stemDown <fis, dis'>16 (
     | % 45
    \stemDown <b, a'>16 ) \stemUp <c, c'>16 \stemUp <b b'>16 \stemUp <a
        a'>16 \stemUp <b b'>16 \stemUp <c c'>16 \stemUp <b b'>16 \stemUp
    <a a'>16 | % 46
    \stemUp <b b'>16 -. -! \clef "treble" \stemUp <d'' b'>16 ( \stemUp
    <gis f'>16 ) \stemUp <f d'>16 ( \stemUp <b, gis'>16 ) \stemUp <c a'>16
    ( \stemUp <fis dis'>16 ) \stemUp <dis c'>16 (  | % 47
    \stemUp <a fis'>16 ) \stemUp <c a'>16 ( \stemUp <fis dis'>16 )
    \stemUp <f d'>16 ( \stemUp <b, gis'>16 ) \stemUp <ais g'>16 (
    \stemUp <e' cis'>16 ) \stemUp <dis c'>16 ( | % 48
    \stemUp <a fis'>16 ) \stemUp <c a'>16 ( \stemUp <fis dis'>16 )
    \stemUp <dis c'>16 ( \stemUp <a fis'>16 ) \stemUp <b gis'>16 (
    \stemUp <f' d'>16 ) \stemUp <d b'>16 ( | % 49
    \stemUp <gis, f'>16 ) \stemUp <b gis'>16 ( \stemUp <f' d'>16 )
    \stemUp <e cis'>16 ( \stemUp <ais, g'>16 ) \stemUp <a fis'>16 (
    \stemUp <dis c'>16 ) \stemUp <d b'>16 (  | \barNumberCheck #50
    \stemUp <gis, f'>16 ) \stemUp <b gis'>16 ( \stemUp <f' d'>16 )
    \stemUp <d b'>16 ( \stemUp <gis, f'>16 ) \stemUp <a fis'>16 (
    \stemUp <dis c'>16 ) \stemUp <c a'>16 ( | % 51
    \stemUp <fis, dis'>16 ) \stemUp <gis fis'>16 ( \stemUp <dis' c'>16 )
    \stemUp <d b'>16 ( \stemUp <gis, f'>16 ) \stemUp <g e'>16 ( \stemUp
    <cis ais'>16 ) \stemUp <c a'>16 (  | % 52
    \stemUp <fis, dis'>16 ) \stemUp <f d'>16 ( \stemUp <b gis'>16 )
    \clef "bass" \stemDown <ais g'>16 ( \stemDown <e cis'>16 ) \stemDown
    <ais g'>16 ( \stemDown <e cis'>16 ) \stemDown <ais g'>16 ( | % 53
    \stemDown <e c'>16 ) \stemDown <ais fis'>16 ( \stemDown <e c'>16 )
    \stemDown <ais fis'>16 ( \stemDown <e c'>16 ) \stemDown <a fis'>16 (
    \stemDown <e c'>16 ) \stemDown <a fis'>16 ( | % 54
    \stemDown <b, b'>16 ) r16 \stemDown e8 ( \stemDown a,8 ) \stemDown c8
    ( ->  | % 55
    \stemUp b8 ) \once \omit TupletBracket
    \times 2/3  {
        \stemUp e16 ( \stemUp fis16 \stemUp e16 }
    \stemUp a,8 ) -. \stemUp c8 ( -> | % 56
    \stemUp b8 ) ^\sempreP \stemUp b,8 ( \stemUp e8 ) \stemUp b'8 ~ ->
    | % 57
    \stemUp b8 \once \omit TupletBracket
    \times 2/3  {
        \stemUp b,16 ( \stemUp cis16 \stemUp b16 }
    \stemUp e8 ) -. \stemUp b'8 ~ ->  | % 58
    \stemUp b8 \once \omit TupletBracket
    \times 2/3  {
        \stemUp e,16 ( \stemUp fis16 \stemUp e16 }
    \stemUp b8 ) -. \stemUp b'8 ~ | % 59
    \stemUp b8 \once \omit TupletBracket
    \times 2/3  {
        \stemUp e,16 ( \stemUp fis16 \stemUp e16 }
    \stemUp b'8 ) -. r8 | \barNumberCheck #60
    r4 r8 \once \omit TupletBracket
    \times 2/3  {
        \stemUp fis16 ( \stemUp gis16 \stemUp fis16 }
     | % 61
    \stemUp b,4 ) r4 | % 62
    \stemUp e16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8 \stemUp
    b16 | % 63
    \stemUp b,16 \stemUp b'8 \stemUp b16 \stemUp e,16 \stemUp b'8
    \stemUp b16  | % 64
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16 | % 65
    \stemUp e,16 \stemUp b'8 \stemUp b16 \stemUp b,16 \stemUp b'8
    \stemUp b16 | % 66
    \stemUp b,16 \stemUp b'8 \stemUp b16 \stemUp e,16 \stemUp b'8
    \stemUp b16 | % 67
    \stemUp e,16 ^\pocoCresc \stemUp e'8 \stemUp e16 \stemUp a,16
    \stemUp e'8 \stemUp e16  | % 68
    \stemUp gis,16 \stemUp gis'8 \stemUp gis16 \stemUp cis,16 \stemUp
    gis'8 \stemUp gis16 | % 69
    \stemDown <cis, e fis ais>16 \stemDown <cis e fis ais>16 \stemDown
    <cis e fis ais>16 \stemDown <cis e fis ais>16 \stemDown <c e fis
        ais>16 \stemDown <c e fis ais>16 \stemDown <c e fis ais>16
    \stemDown <c e fis ais>16 | \barNumberCheck #70
    \stemDown <b e gis b>2 | % 71
    \stemDown fis'16 \stemDown b16 \stemDown b,16 \stemDown b'16
    \stemDown cis,16 \stemDown gis'16 \stemDown gis,16 \stemDown gis'16
     | % 72
    \stemUp dis16 \stemUp gis16 \stemUp gis,16 \stemUp gis'16 \stemDown
    a,16 \stemDown e'16 \stemDown e,16 \stemDown e'16 | % 73
    \stemUp b16 \stemUp e16 \stemUp e,16 \stemUp e'16 \stemUp c16
    \stemUp e16 \stemUp e,16 \stemUp e'16 | % 74
    \stemUp b16 \stemUp e16 \stemUp e,16 \stemUp e'16 \stemUp c16
    \stemUp e16 \stemUp e,16 \stemUp e'16  | % 75
    \stemUp b16 \stemUp e16 \stemUp e,16 \stemUp e'16 \stemUp b16
    \stemUp e16 \stemUp e,16 \stemUp e'16 | % 76
    \stemUp b16 \stemUp e16 \stemUp e,16 \stemUp e'16 \stemUp b16
    \stemUp e16 \stemUp e,16 \stemUp b'16 ~ | % 77
    \stemUp <e, b'>2 _\fermata \bar "|."
    }

PartPOneVoiceTwo =  \relative gis {
    \clef "treble" \time 2/4 \key e \major \partial 8 s8 | % 1
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown a16 \stemDown b16 \stemDown a16 \stemDown b16 | % 2
    \stemDown a16 \stemDown b16 \stemDown a16 \stemDown b16 \stemDown
    gis16 \stemDown b16 \stemDown gis16 \stemDown b16 | % 3
    \stemDown gis16 \stemDown e'16 \stemDown b16 \stemDown e16 \stemDown
    dis16 \stemDown a'16 \stemDown b,16 \stemDown dis16  | % 4
    \stemDown b16 \stemDown e16 \stemDown gis,16 \stemDown b16 \stemDown
    <a cis>16 ( \stemDown <b dis>16 \stemDown <a cis>16 \stemDown <b
        dis>16 | % 5
    \stemDown <a cis>16 \stemDown <b dis>16 \stemDown <a cis>16
    \stemDown <b dis>16 ) \stemDown gis16 \stemDown b16 \stemDown gis16
    \stemDown b16 | % 6
    \stemDown d16 \stemDown e16 \stemDown d16 \stemDown e16 \stemDown
    cis16 \stemDown e16 \stemDown cis16 \stemDown e16 | % 7
    \stemDown cis16 \stemDown e16 \stemDown cis16 \stemDown e16
    \stemDown b16 _\markup{ \bold\italic {stretto} } \stemDown e16
    \stemDown b16 \stemDown e16  | % 8
    \stemDown ais,16 \stemDown e'16 \stemDown ais,16 \stemDown e'16
    \stemDown a,16 \stemDown b16 \stemDown a16 \stemDown b16 | % 9
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown a16 \stemDown b16 \stemDown a16 \stemDown b16 |
    \barNumberCheck #10
    \stemDown a16 \stemDown b16 \stemDown a16 \stemDown b16 \stemDown
    gis16 \stemDown b16 \stemDown gis16 \stemDown b16  | % 11
    \stemDown gis16 \stemDown e'16 \stemDown b16 \stemDown e16 \stemDown
    dis16 \stemDown a'16 \stemDown b,16 \stemDown dis16 | % 12
    \stemDown b16 \stemDown e16 \stemDown gis,16 \stemDown b16 \stemDown
    <a cis>16 ( \stemDown <b dis>16 \stemDown <a cis>16 \stemDown <b
        dis>16 | % 13
    \stemDown <a cis>16 \stemDown <b dis>16 \stemDown <a cis>16
    \stemDown <b dis>16 ) \stemDown gis16 \stemDown b16 \stemDown gis16
    \stemDown b16 | % 14
    \stemDown <d fis>16 \stemDown <e gis>16 \stemDown <d fis>16
    \stemDown <e gis>16 \stemDown cis16 \stemDown e16 \stemDown cis16
    \stemDown e16  | % 15
    \stemDown <fis bis>16 \stemDown gis16 \stemDown <fis ais>16
    \stemDown <gis bis>16 \stemDown e16 \stemDown gis16 \stemDown e16
    \stemDown gis16 s2 | % 17
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16 | % 18
    \stemDown dis,16 \stemDown fis16 \stemDown dis16 \stemDown fis16
    \stemDown e16 \stemDown gis16 \stemDown e16 \stemDown gis16
     | % 19
    \stemDown b,16 \stemDown dis16 \stemDown b16 \stemDown dis16
    \stemDown cis16 \stemDown e16 \stemDown cis16 \stemDown e16 |
    \barNumberCheck #20
    \stemDown gis,16 \stemDown b16 _\markup{ \bold\italic {rall.} }
    \stemDown gis16 \stemDown b16 \stemDown gis16 _\pp \stemDown b16
    \stemDown gis16 \stemDown b16  | % 21
    \stemDown gis4 s2 \stemDown e'8 \stemDown gis16 \stemDown fis16 s2.
    \stemDown e8 \stemDown gis16 \stemDown fis16  s2. \stemDown
    fis8 \stemDown a16 \stemDown gis16 s2  s4 \stemDown fis8
    \stemDown a16 \stemDown gis16 s2 | \barNumberCheck #30
    g16 \rest \stemDown <cis, e>16 \stemDown <d fis>8. \stemDown <d fis>16
    \stemDown <d e>8  | % 31
    g16 \rest \stemDown <c, e>16 \stemDown <d f>8. \stemDown <d f>16
    \stemDown <d e>8 s16*7 \stemDown <e' g>16 ( | % 33
    \stemDown <b' cis>16 ) s16*7  | % 34
    g,16 \rest \stemDown <dis fis>16 \stemDown <e gis>8. \stemDown <e
        gis>16 \stemDown <e fis>8 | % 35
    g16 \rest \stemDown <d fis>16 \stemDown <e g>8. \stemDown <e g>16
    \stemDown <e fis>8 s16*7 \stemDown <fis' a>16 (  | % 37
    \stemDown <cis' dis>16 ) s16*15  s1  s1  s1
     s1  s1.  s1  s8*9 \stemDown d,,16
    \stemDown e16 \stemDown cis16 \stemDown e16 \stemDown a,16 \stemDown
    e'16  | % 55
    \stemDown a,16 \stemDown dis16 \stemDown d16 \stemDown e16 \stemDown
    cis16 \stemDown e16 \stemDown a,16 \stemDown e'16 | % 56
    \stemDown a,16 \stemDown dis16 \stemDown a16 \stemDown b16 \stemDown
    gis16 \stemDown b16 \stemDown g16 \stemDown b16 | % 57
    \stemDown fis16 \stemDown b16 \stemDown a16 \stemDown b16 \stemDown
    gis16 \stemDown b16 \stemDown g16 \stemDown b16  | % 58
    \stemDown fis16 \stemDown b16 \stemDown g16 -> \stemDown b16
    \stemDown fis16 \stemDown b16 \stemDown g16 -> \stemDown b16 | % 59
    \stemDown fis16 \stemDown b16 \stemDown g16 -> \stemDown b16
    \stemDown fis16 \stemDown b16 \stemDown g16 -> \stemDown b16 s2
     s2 | % 62
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown a16 \stemDown b16 \stemDown a16 \stemDown b16 | % 63
    \stemDown a16 \stemDown b16 \stemDown a16 \stemDown b16 \stemDown
    gis16 \stemDown b16 \stemDown gis16 \stemDown b16  | % 64
    \stemDown gis16 \stemDown e'16 \stemDown b16 \stemDown e16 \stemDown
    dis16 \stemDown a'16 \stemDown b,16 \stemDown dis16 | % 65
    \stemDown b16 \stemDown e16 \stemDown gis,16 \stemDown b16 \stemDown
    <a cis>16 \stemDown <b dis>16 \stemDown <a cis>16 \stemDown <b dis>16
    | % 66
    \stemDown <a cis>16 \stemDown <b dis>16 \stemDown <a cis>16
    \stemDown <b dis>16 \stemDown gis16 \stemDown b16 \stemDown gis16
    \stemDown b16 | % 67
    \stemDown <d fis>16 \stemDown <e gis>16 \stemDown <d fis>16
    \stemDown <e gis>16 \stemDown cis16 \stemDown e16 \stemDown cis16
    \stemDown e16  | % 68
    \stemDown <fis bis>16 \stemDown gis16 \stemDown <fis ais>16
    \stemDown <gis bis>16 \stemDown e16 \stemDown gis16 \stemDown e16
    \stemDown gis16 s2 | \barNumberCheck #70
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16 | % 71
    \stemDown dis,16 \stemDown fis16 \stemDown dis16 \stemDown fis16
    \stemDown e16 \stemDown gis16 \stemDown e16 \stemDown gis16  | % 72
    \stemDown b,16 \stemDown dis16 \stemDown b16 \stemDown dis16
    \stemDown cis16 \stemDown e16 \stemDown cis16 \stemDown e16 | % 73
    \stemDown gis,16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown a16 \stemDown c16 \stemDown a16 \stemDown c16 | % 74
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown a16 \stemDown c16 \stemDown a16 \stemDown c16  | % 75
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown gis16 _\markup{ \bold\italic {ritenuto} } \stemDown b16
    \stemDown gis16 \stemDown b16 | % 76
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16
    \stemDown gis16 \stemDown b16 \stemDown gis16 \stemDown b16 s2 \bar
    "|."
    }

PartPOneVoiceThree =  \relative dis' {
    \clef "treble" \time 2/4 \key e \major \partial 8 s4. \stemUp dis4 ~
    | % 2
    \stemUp dis8 \stemUp dis8 s2.  s1*2  s2. \stemUp dis4 ~
    | \barNumberCheck #10
    \stemUp dis8 \stemUp dis8 s4  s1*2  s1*2 
    s1  s1*2  s1.  s1.  s1.  s1.
     s1  s1  s1  s1  s1  s1.
     s1  s1.  s1.  s4. \stemUp g,8 | % 59
    \stemUp fis8 \stemUp g8 s4 | \barNumberCheck #60
    \stemUp fis8 s4.  s2. \stemUp dis'4 ~ | % 63
    \stemUp dis8 \stemUp dis8 s4  s1*2  s1*2  s1.
     s1. \bar "|."
    }

PartPOneVoiceSix =  \relative e, {
    \clef "bass" \time 2/4 \key e \major \partial 8 s8 | % 1
    \stemDown e4 \stemDown b4 | % 2
    \stemDown b4 \stemDown e4 | % 3
    \stemDown e4 \stemDown b4  | % 4
    \stemDown e4 \stemDown b4 | % 5
    \stemDown b4 \stemDown e4 | % 6
    \stemDown e4 \stemDown a4 | % 7
    \stemDown a4 \stemDown b4  | % 8
    \stemDown cis4 \stemDown b4 | % 9
    \stemDown e,4 \stemDown b4 | \barNumberCheck #10
    \stemDown b4 \stemDown e4  | % 11
    \stemDown e4 \stemDown b4 | % 12
    \stemDown e4 \stemDown b4 | % 13
    \stemDown b4 \stemDown e4 | % 14
    \stemDown e4 \stemDown a4  | % 15
    \stemDown gis4 \stemDown cis4 s1.  s8*7 \stemDown e,8 ~
     | % 21
    \stemUp e4 r4 s2. r4 s2  s4 r4 s2. r4  s1 |
    \barNumberCheck #30
    \stemDown a8. \stemDown e16 \stemDown b'8. \stemDown e,16  | % 31
    \stemDown a8. \stemDown e16 \stemDown b'8. \stemDown e,16 s8. \clef
    "treble" s4 \stemDown <b''' cis>16 ( s16*5 \clef "bass" | % 33
    \stemDown e,16 ) \stemDown g16 s16  | % 34
    \stemDown b,16 \stemDown fis16 \stemDown fis,16 \stemDown cis'8.
    \stemDown fis,16 s16 | % 35
    \stemDown b8. \stemDown fis16 \stemDown cis'8. \stemDown fis,16 s8.
    \clef "treble" s4 \stemDown <cis''' dis>16 (  s16*5 \clef
    "bass" | % 37
    \stemUp fis,16 ) \stemUp a16 s16*9  s1  s16*11 \clef
    "treble" s4 \clef "bass" s16  s16*11 \clef "treble" s4 \clef
    "bass" s16  s16*9 \clef "treble" s16*7  s1.
     s1  s8. \clef "bass" s16*21  s1.  s1.
     s2 | % 62
    \stemDown e,,4 \stemDown b4 | % 63
    \stemDown b4 \stemDown e4  | % 64
    \stemDown e4 \stemDown b4 | % 65
    \stemDown e4 \stemDown b4 | % 66
    \stemDown b4 \stemDown e4 | % 67
    \stemDown e4 \stemDown a4  | % 68
    \stemDown gis4 \stemDown cis4 s1.  s1.  s1. \bar "|."
    }



musicAll = <<
        
        \new PianoStaff
        <<
            \set PianoStaff.instrumentName = "Piano"
            
            \context Staff = "1" << 
                \mergeDifferentlyDottedOn\mergeDifferentlyHeadedOn
                \context Voice = "PartPOneVoiceOne" {  \voiceOne \PartPOneVoiceOne }
                \context Voice = "PartPOneVoiceTwo" {  \voiceTwo \PartPOneVoiceTwo }
                \context Voice = "PartPOneVoiceThree" {  \voiceThree \PartPOneVoiceThree }
                >> \context Staff = "2" <<
                \mergeDifferentlyDottedOn\mergeDifferentlyHeadedOn
                \context Voice = "PartPOneVoiceFive" {  \voiceOne \PartPOneVoiceFive }
                \context Voice = "PartPOneVoiceSix" {  \voiceTwo \PartPOneVoiceSix }
                >>
            >>
        
        >>
    
