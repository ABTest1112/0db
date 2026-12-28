// Namespace "hooks": the hook editor popover and the "Hook ideas" library.
import type { Messages } from "../config";

const en = {
  editor: {
    title: "Hook",
    close: "Close",
    inputLabel: "Hook text",
    placeholder: "POV: I think I made a hit",
    counter: "{n} / {max}",
    ideas: "Ideas",
    shuffle: "Shuffle ideas",
    all: "All ideas",
    useEverywhere: "Use on every version",
    remove: "Remove",
    done: "Done",
  },
  library: {
    title: "Hook ideas",
    intro:
      "{n} opening lines to borrow. Pick one and it drops straight into your hook, ready to edit. Words in brackets are blanks: swap in your own artists, genres and gear.",
    all: "All",
    categories: "Categories",
    use: "Use",
    useLine: "Use this hook: {line}",
    close: "Close",
  },
};

const he: Messages<typeof en> = {
  editor: {
    title: "הוק",
    close: "סגירה",
    inputLabel: "טקסט ההוק",
    placeholder: "POV: נראה לי שעשיתי להיט",
    counter: "{n} / {max}",
    ideas: "רעיונות",
    shuffle: "ערבוב רעיונות",
    all: "כל הרעיונות",
    useEverywhere: "להשתמש בכל הגרסאות",
    remove: "הסרה",
    done: "סיום",
  },
  library: {
    title: "רעיונות להוק",
    intro:
      "{n} שורות פתיחה לשאול. בוחרים אחת והיא נכנסת ישר להוק, מוכנה לעריכה. מילים בסוגריים הן מקומות ריקים: שימו שם את האמנים, הז׳אנרים והציוד שלכם.",
    all: "הכל",
    categories: "קטגוריות",
    use: "שימוש",
    useLine: "להשתמש בהוק: {line}",
    close: "סגירה",
  },
};

const messages = { en, he };
export default messages;
