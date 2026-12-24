/** The map's durations, in milliseconds. */
export const mapDurations = {
  hop: 750,
  /** A miss: the camera and the marker reach out, then come back. */
  missOut: 1100,
  missBack: 450,
  /** The whole route again after a win: per hop, and at most in all. */
  replayHop: 300,
  replayMax: 1800,
  /** The good route being drawn, after a win or giving up. */
  best: 1200,
  /** A last look at the map before the result. */
  hold: 500,
};
