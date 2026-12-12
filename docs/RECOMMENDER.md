# Recommendation engine (offline)

File: `src/recommender/engine.ts`. Pure functions. No network, no AI API, no randomness except "Surprise me".

## Candidates
Only books you own that are To Be Read or Paused. Finished and Currently Reading books are excluded (option to include finished).
Books you marked **Not for me**, **Already read** or **Hide** are never shown again (until you reset the taste profile).

## Score
Weighted average of these components. A component with no data yet is dropped and the rest are renormalised, so a brand-new profile still ranks sensibly.

| Component | Weight | Meaning |
| --- | --- | --- |
| genre | 0.30 | Favourite genres (explicit) plus genres from books you rated above 3, favourited, liked |
| mood | 0.20 | The mood you picked in Discover, or your profile moods, versus the moods tagged on the book |
| author | 0.15 | Favourite authors plus authors of books you rated highly |
| tag | 0.15 | Tags shared with books you liked |
| length | 0.10 | Page count versus your preference (unknown page count counts as neutral) |
| affinity | 0.10 | Average similarity to your three most similar liked books |

Penalties: a genre you chose to avoid subtracts 0.6; a genre you rated badly or marked Not for me subtracts up to 0.15.

## Learning signals
Rating maps 1..5 to -1..+1. Finishing without rating is a weak +0.2. Favourite adds +0.8. Like / More like this add +0.5. Not for me adds -1.

## Diversity
Greedy selection: each time a book is picked, later candidates with the same primary genre or author lose 0.08 per earlier pick.

## Explanations
Reasons are built only from matches that actually happened ("Matches your favourite genre: Fantasy", "Similar to X, which you liked"). With no taste data the screen says it is not personalised yet.

## Known limits (v1)
- Only recommends from your own library. It cannot find new books to buy or borrow.
- It depends on genres, moods and tags you set per book. Milestone 5 will read EPUB metadata to pre-fill some of that.
- Cover colours and reading-time patterns are not used yet.
