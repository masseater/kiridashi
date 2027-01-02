use kiridashi_worker::protocol::{TranscribedSegment, WordTiming};

const PAUSE_MS: u64 = 400;
const MAX_LINE_MS: u64 = 15_000;
const SENTENCE_ENDS: [char; 7] = ['。', '！', '？', '!', '?', '…', '♪'];

const CLOSING_MARKS: [char; 6] = ['」', '』', '）', ')', '"', '”'];

pub struct Piece {
    pub bytes: Vec<u8>,
    pub start_ms: u64,
    pub end_ms: u64,
    pub probability: f64,
}

pub fn join_pieces(pieces: &[Piece]) -> Vec<WordTiming> {
    let mut words = Vec::new();
    let mut bytes: Vec<u8> = Vec::new();
    let mut first = 0;
    for (index, piece) in pieces.iter().enumerate() {
        if bytes.is_empty() {
            first = index;
        }
        bytes.extend(&piece.bytes);
        if let Ok(word) = str::from_utf8(&bytes) {
            let parts = &pieces[first..=index];
            let sum: f64 = parts.iter().map(|part| part.probability).sum();
            words.push(WordTiming {
                word: word.to_owned(),
                start_ms: pieces[first].start_ms,
                end_ms: piece.end_ms.max(pieces[first].start_ms),
                probability: (sum / parts.len() as f64).clamp(0.0, 1.0),
            });
            bytes.clear();
        }
    }
    words
}

pub fn is_mark(word: &str) -> bool {
    !word.trim().is_empty() && !word.chars().any(char::is_alphanumeric)
}

fn ends_sentence(line: &[WordTiming]) -> bool {
    line.iter()
        .rev()
        .map(|word| {
            word.word.trim_end_matches(|mark: char| {
                mark.is_whitespace() || CLOSING_MARKS.contains(&mark)
            })
        })
        .find(|word| !word.is_empty())
        .is_some_and(|word| word.ends_with(SENTENCE_ENDS))
}

fn starts_line(line: &[WordTiming], next: &WordTiming, changes_ms: &[u64]) -> bool {
    let (Some(first), Some(last)) = (line.first(), line.last()) else {
        return false;
    };
    if is_mark(&next.word) {
        return false;
    }
    let crosses_change = changes_ms
        .iter()
        .any(|&change| last.start_ms < change && change <= next.start_ms.midpoint(next.end_ms));
    ends_sentence(line)
        || next.start_ms.saturating_sub(last.end_ms) >= PAUSE_MS
        || next.end_ms.saturating_sub(first.start_ms) > MAX_LINE_MS
        || crosses_change
}

fn segment_of(words: Vec<WordTiming>) -> Option<TranscribedSegment> {
    let text: String = words.iter().map(|word| word.word.as_str()).collect();
    let text = text.trim();
    let start_ms = words.first()?.start_ms;
    let end_ms = words.last()?.end_ms.min(start_ms + MAX_LINE_MS);
    (text.chars().any(char::is_alphanumeric) && end_ms > start_ms).then(|| TranscribedSegment {
        start_ms,
        end_ms,
        raw_transcript: text.to_owned(),
        words,
    })
}

pub fn split_lines(words: Vec<WordTiming>, changes_ms: &[u64]) -> Vec<TranscribedSegment> {
    let mut segments = Vec::new();
    let mut line: Vec<WordTiming> = Vec::new();
    for word in words {
        if starts_line(&line, &word, changes_ms) {
            segments.extend(segment_of(std::mem::take(&mut line)));
        }
        line.push(word);
    }
    segments.extend(segment_of(line));
    segments
}

#[cfg(test)]
mod tests {
    use super::{Piece, join_pieces, split_lines};
    use kiridashi_worker::protocol::WordTiming;

    fn word(text: &str, start_ms: u64, end_ms: u64) -> WordTiming {
        WordTiming {
            word: text.to_owned(),
            start_ms,
            end_ms,
            probability: 0.9,
        }
    }

    fn lines(words: Vec<WordTiming>, changes_ms: &[u64]) -> Vec<String> {
        split_lines(words, changes_ms)
            .into_iter()
            .map(|segment| segment.raw_transcript)
            .collect()
    }

    #[test]
    fn joins_tokens_that_cut_a_character() {
        let bytes = "薔薇".as_bytes();
        let piece = |range: std::ops::Range<usize>, start_ms| Piece {
            bytes: bytes[range].to_vec(),
            start_ms,
            end_ms: start_ms + 100,
            probability: 0.5,
        };
        let words = join_pieces(&[piece(0..2, 0), piece(2..3, 100), piece(3..6, 200)]);
        let seen: Vec<(&str, u64, u64)> = words
            .iter()
            .map(|word| (word.word.as_str(), word.start_ms, word.end_ms))
            .collect();
        assert_eq!(seen, [("薔", 0, 200), ("薇", 200, 300)]);
    }

    #[test]
    fn breaks_at_sentence_ends_pauses_and_speaker_changes() {
        let words = vec![
            word("行く", 0, 300),
            word("ぞ", 300, 500),
            word("。", 500, 600),
            word("」", 600, 650),
            word("待て", 700, 1_000),
            word("よ", 1_400, 1_600),
            word("なぜ", 1_650, 1_900),
        ];
        assert_eq!(lines(words, &[1_640]), ["行くぞ。」", "待て", "よ", "なぜ"]);
    }

    #[test]
    fn never_exceeds_fifteen_seconds() {
        let words = (0..40)
            .map(|index| word("あ", index * 1_000, index * 1_000 + 1_000))
            .collect();
        let segments = split_lines(words, &[]);
        assert_eq!(segments.len(), 3);
        assert!(
            segments
                .iter()
                .all(|segment| segment.end_ms - segment.start_ms <= 15_000)
        );
    }
}
