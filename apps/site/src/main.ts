import "./site.css";
import { copying } from "./copy.ts";
import { theming } from "./theme.ts";
import { joining } from "./waitlist.ts";

theming(document);
copying(document);
joining(document, fetch.bind(globalThis));
