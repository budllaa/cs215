# Two People, Two Wrapped Worlds

### A CS 215 Final Project by Ajsel and Aerith  
Whitman College · Fall 2026

**Spotify Wrapped tells us what we listened to. We wanted to understand how we listen.**

This project compares two personal Spotify listening histories to examine not only musical preference, but also the structure of listening behavior. We look at artist overlap, time of day, repetition and exploration, changes across months, and whether the two listeners can still be distinguished after artist and track names are removed.

## Interactive Project

**[View the full interactive data story](https://budllaa.github.io/cs215/final-project/)**

The project page is designed as a scrolling data-journalism story for a general audience. It includes an interactive Artist Atlas, listening clocks, monthly listening rivers, similarity analysis, and a PCA visualization.

## Main Questions

We organized the analysis around six questions:

1. How similar are our most-listened-to artists?
2. Do we listen to music at different times of day?
3. Is one person's listening more concentrated around a small group of artists?
4. How does each person's dominant artist mix change from month to month?
5. Are our artist profiles becoming more similar or more different over time?
6. Can PCA distinguish our monthly listening behavior without using artist or track identity?

## Main Findings

Our two histories are much more different than a simple list of shared artists suggests.

- We analyzed **18,314 meaningful listening events** from the complete shared period of **April through November 2026**.
- Our overall artist-profile cosine similarity is approximately **0.039**, indicating very different weighted artist distributions.
- We share **106 artists** somewhere in the comparison period, but only **Ariana Grande** and **Lizzy McAlpine** appear in both top-20 artist lists.
- Ajsel's listening peaks around **8 AM Pacific**, while Aerith's peaks around **2 PM**.
- Ajsel's top ten artists account for about **36%** of listening time, compared with about **54%** for Aerith.
- Monthly similarity does not steadily increase. **July 2026** is the most similar month and **October 2026** is the least similar.
- PCA separates the two listeners even when artist and track names are completely removed. The first principal component explains about **47%** of the behavioral variation.

The final result suggests that listening histories differ not only in **what** people choose to hear, but also in **how** they listen.

## Repository Structure

```text
cs215/
│
├── README.md
├── _config.yml
│
└── final-project/
    │
    ├── index.html
    ├── FINAL_Two_People_Two_Wrapped_Worlds.ipynb
    ├── spotify_listening_processed.csv
    ├── README.md
    │
    └── assets/
        ├── style.css
        ├── analysis.js
        ├── artist_atlas.js
        └── script.js
```

### `final-project/FINAL_Two_People_Two_Wrapped_Worlds.ipynb`

The complete analysis notebook.

It contains:

- data preparation and methodology
- six research questions
- data transformations and aggregations
- time-series analysis
- `.merge()` and `.diff()`
- cosine similarity
- normalized Shannon entropy
- PCA
- visualizations
- interpretations
- limitations
- reflection
- collaboration and resource documentation

### `final-project/spotify_listening_processed.csv`

The processed dataset used for the public analysis and website.

The original Spotify account exports are **not included** because they contain additional personal account information that is not necessary for the project.

The public dataset contains only the fields needed for analysis:

- listener
- month
- hour
- weekday
- weekend indicator
- artist name
- track name
- listening minutes

### `final-project/index.html`

The main interactive project page published through GitHub Pages.

### `final-project/assets/style.css`

The visual design, responsive layout, typography, accessibility rules, and animation styling for the project website.

### `final-project/assets/analysis.js`

Recreates the notebook's core calculations in JavaScript so the interactive webpage can calculate its visualizations directly from the processed CSV.

### `final-project/assets/artist_atlas.js`

Builds the interactive Artist Atlas using D3.

Each artist is positioned according to:

- which listener gives the artist more weight
- when the artist was most active during the comparison period
- the artist's combined importance across both histories

### `final-project/assets/script.js`

Controls the interactive story, including:

- scrollytelling
- listening clocks
- artist concentration visualization
- monthly artist rivers
- cosine-similarity timeline
- PCA visualization
- tooltips
- responsive behavior
- the animated melodic thread connecting the sections

## Data Preparation

The original data came from Spotify personal account data exports.

Before analysis, we:

1. combined the music streaming-history files,
2. converted Spotify timestamps into datetime values,
3. converted timestamps to Pacific Time to create a common reference frame,
4. extracted month, hour, weekday, and weekend information,
5. converted playback duration from milliseconds to minutes,
6. restricted both histories to the same complete period, April through November 2026,
7. removed plays shorter than 30 seconds from the main analysis,
8. normalized artist and track names for matching,
9. exported only the fields required for the public analysis.

The 30-second threshold is a methodological choice for this project. It is intended to remove most accidental starts and very short skips.

## Why We Use Normalized Measures

The original listening histories are not the same size.

Ajsel has substantially more meaningful listening events than Aerith during the comparison period. Comparing raw counts would therefore mostly measure how much data each person generated.

For direct comparisons, we instead use measures such as:

- share of listening time
- artist-profile vectors
- normalized Shannon entropy
- artists per 100 plays
- monthly proportions

This allows us to compare listening structure rather than dataset size.

## New Techniques

The project required each group member to research and apply a technique not previously used in class.

### Cosine Similarity

We use cosine similarity to compare complete artist-share vectors.

Rather than asking only whether both listeners played the same artists, cosine similarity considers how much weight each artist receives in each person's listening distribution.

We learned the technique through the scikit-learn documentation:

https://scikit-learn.org/stable/modules/generated/sklearn.metrics.pairwise.cosine_similarity.html

### Normalized Shannon Entropy

We use normalized Shannon entropy to measure how evenly listening time is distributed across artists.

A value closer to 1 indicates that listening time is distributed more evenly. A lower value indicates stronger concentration around a smaller group of artists.

We learned the measure through the SciPy documentation:

https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.entropy.html

## Course Techniques

The project also applies methods studied during CS 215, including:

- pandas data cleaning
- grouping and aggregation
- datetime-derived variables
- data transformation
- `.merge()`
- `.diff()`
- time-series analysis
- normalized comparisons
- visualization
- feature standardization
- Principal Component Analysis

## Reproducing the Analysis

The main analysis is contained in:

`final-project/FINAL_Two_People_Two_Wrapped_Worlds.ipynb`

To reproduce the public analysis:

1. Open the notebook in Google Colab.
2. Make sure `spotify_listening_processed.csv` is available in the notebook environment.
3. Select **Runtime → Run all**.
4. The notebook will recreate the analyses and visualizations used in the project.

The raw Spotify account archives are not required to reproduce the public analysis.

## Website

The website is built with static HTML, CSS, JavaScript, and D3 so it can run directly through GitHub Pages.

The webpage reads the processed CSV and recreates the important calculations in the browser. The JavaScript also includes checks against the notebook's expected results.

The website includes:

- a custom Wrapped summary
- an interactive Artist Atlas
- 24-hour listening clocks
- an exploration-versus-concentration visualization
- monthly artist rivers
- an animated cosine-similarity timeline
- a PCA map of person-month listening behavior
- methodological and privacy notes

## Privacy

This project uses personal behavioral data, so we intentionally publish only what is needed for the analysis.

The original Spotify exports are not included in this repository.

They contain information beyond the scope of this project. The public dataset is a reduced version created specifically for reproducibility while limiting unnecessary disclosure.

Spotify listening history can show patterns of behavior, but it cannot explain emotion, memory, intention, or why a particular song mattered to someone.

## Limitations

Several limitations are important when interpreting the results.

The two original listening histories are unequal in size, which is why we rely primarily on normalized measures.

All timestamps use Pacific Time for consistency. Listening that occurred while traveling may therefore appear at a different hour from the listener's actual local time.

The 30-second cutoff is our own methodological decision.

The Spotify export used here does not provide reliable genre information for every artist, so we intentionally avoid unsupported genre comparisons.

Finally, this is a comparison of two people. The results describe our listening histories and should not be generalized to a larger population.

## Collaboration

Ajsel and Aerith worked jointly in a shared Colab notebook.

We met twice each week for three weeks and both contributed to:

- data cleaning
- analysis
- code
- visualization decisions
- interpretation
- revision

## Outside Resources

We used course materials and official documentation while completing the project.

ChatGPT was used for debugging, organizing parts of the code, and developing the interactive user-facing visualization. We checked the calculations, outputs, and written interpretations against our data.

Other referenced documentation includes:

- [Spotify: Understanding your data](https://support.spotify.com/us/article/understanding-your-data/)
- [scikit-learn: Cosine Similarity](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.pairwise.cosine_similarity.html)
- [SciPy: Entropy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.entropy.html)
- [scikit-learn: PCA](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.PCA.html)

## Project Links

**Interactive project:**  
https://budllaa.github.io/cs215/final-project/

**Analysis notebook:**  
[`final-project/FINAL_Two_People_Two_Wrapped_Worlds.ipynb`](final-project/FINAL_Two_People_Two_Wrapped_Worlds.ipynb)

**Processed dataset:**  
[`final-project/spotify_listening_processed.csv`](final-project/spotify_listening_processed.csv)

---

### Final takeaway

**Spotify Wrapped tells us what we listened to. We wanted to understand how we listen.**

## AI and Development Assistance

We used AI tools as part of the development process.

ChatGPT was used primarily for debugging and helping us organize parts of the analysis (not the analysis itself).

Claude Code was used to help develop the front-end presentation of the project website, especially the HTML, CSS, JavaScript structure, animations, responsive layout, and interactive data visualizations in the page itself outside of Colab.

All project findings, methodological choices, statistics, and interpretations were checked against our notebook and processed Spotify dataset before publication. We also reviewed and tested the final website ourselves.

