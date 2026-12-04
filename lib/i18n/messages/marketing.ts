// Namespace "marketing". Fill `en` and mirror every key in `he`.
import type { Messages } from "../config";

const en = {};

const he: Messages<typeof en> = {};

export default { en, he };
