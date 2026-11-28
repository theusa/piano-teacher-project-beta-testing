\version "2.25.12"
\include "defs.ly"
\include "music.ly"
#(open-dump "unfolded.txt")
\score { \unfoldRepeats \musicAll
  \layout { \context { \Score \consists #Dump_engraver } } }
