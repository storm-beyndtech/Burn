import "./site.css";
import "./docs.css";
import { counting } from "./clock.ts";
import { copying } from "./copy.ts";
import { following } from "./here.ts";
import { theming } from "./theme.ts";
import { joining } from "./waitlist.ts";

theming(document);
copying(document);
counting(document);
following(document);
joining(document, fetch.bind(globalThis));
