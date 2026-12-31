import "./site.css";
import { counting } from "./clock.ts";
import { copying } from "./copy.ts";
import { theming } from "./theme.ts";
import { joining } from "./waitlist.ts";

theming(document);
copying(document);
counting(document);
joining(document, fetch.bind(globalThis));
