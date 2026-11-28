\version "2.25.12"
\include "defs.ly"
\include "music.ly"
#(set-global-staff-size 19)
\paper { paper-width = 140\mm paper-height = 2000\mm top-margin = 4\mm bottom-margin=4\mm left-margin=4\mm right-margin=4\mm
 ragged-bottom = ##t ragged-last-bottom = ##t indent = 0 print-page-number = ##f tagline = ##f
 page-breaking = #ly:minimal-breaking system-system-spacing.basic-distance = #14 }
\header { tagline = ##f }
#(open-dump "folded.txt")
\score { \musicAll
  \layout { \context { \Score \consists #Dump_engraver \override NoteHead.output-attributes = #'((class . "nh")) \override BarNumber.break-visibility = ##(#f #t #t) } } }
