// The canvas uses the same embedded face as the page, with its shorter fallback list.
export const CANVAS_FONT = '"Ashen Sans", "Ashen Sans JP", "Noto Sans KR", sans-serif';

const weight = { regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800 };
const size = { minor: '10px', small: '11px', label: '13px', body: '14px', large: '25px', display: '30px' };

export const canvasFonts = {
  minor: `${weight.medium} ${size.minor} ${CANVAS_FONT}`,
  small: `${weight.semibold} ${size.small} ${CANVAS_FONT}`,
  label: `${weight.semibold} ${size.label} ${CANVAS_FONT}`,
};

// Ashen Serif and Ashen Serif JP contain only the letters of the game title. The faces with JP hold kana and kanji alone; in Japanese theirs comes first for the sake of its punctuation.
export const typographyCss = `
  --sans: "Ashen Sans", "Ashen Sans JP", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif;
  --sans-ja: "Ashen Sans JP", "Ashen Sans", "Hiragino Sans", "Yu Gothic", Meiryo, "Noto Sans JP", system-ui, sans-serif;
  --title-face: "Ashen Serif", "Ashen Serif JP", serif;
  --fw-regular: ${weight.regular};
  --fw-medium: ${weight.medium};
  --fw-semibold: ${weight.semibold};
  --fw-bold: ${weight.bold};
  --fw-heavy: ${weight.heavy};

  /* Menu hierarchy */
  --fs-screen: ${size.display};
  --fs-part: ${size.large};
  --fs-section: 21px;
  --fs-group: 18px;
  --fs-item: 16px;
  --fs-button: ${size.body};
  --fs-text: ${size.label};
  --fs-small: 12px;
  --fs-key: 0.85em;
  --fs-start: 27px;
  --fs-title: clamp(48px, 9vw, 96px);
  --fs-ending: clamp(36px, 6vw, 64px);
  --fs-story: clamp(17px, 2.1vw, 20px);
  --fs-lead: 17px;
  --fs-chapter: clamp(28px, 5vw, 46px);
  --fs-epilogue: clamp(18px, 2.4vw, 22px);
  --fs-result: clamp(38px, 7vw, 62px);
  --fs-score: clamp(38px, 7vw, 60px);
  --fs-result-compact: clamp(34px, 6vw, 46px);
  --fs-subheading: 24px;
  --fs-mission: clamp(28px, 4.4vw, 40px);
  --fs-value: 20px;

  /* Cockpit labels, readouts and prompts */
  --fs-hud: ${size.body};
  --fs-count: ${size.large};
  --fs-critical: ${size.display};
  --fs-minor: ${size.minor};
  --fs-distance: 10.5px;
  --fs-caption: ${size.small};
  --fs-detail: 11.5px;
  --fs-notice: 12.5px;
  --fs-task: 13.5px;
  --fs-emphasis: 15px;
  --fs-code: 19px;
  --fs-banner: 26px;
  --fs-zone: 32px;
  --fs-spares: 36px;
  --fs-pilot-spares: 46px;
  --fs-goal: clamp(17px, 1vw, 22px);
  --fs-clock: clamp(19px, 1.15vw, 25px);
  --fs-radio: max(16px, 2.5vh);
  --fs-radio-history: max(14px, 2vh);
  --fs-hud-key: 0.78em;
  --fs-cancel: clamp(14px, 0.83vw, 16px);
  --fs-cancel-key: 1.05em;
`;
