import type { Meta, StoryObj } from "@storybook/react-vite";
import styles from "./Welcome.module.css";

function Welcome() {
  return (
    <main className={styles.welcome}>
      <h1 className={styles.title}>Burn workshop</h1>
      <p className={styles.body}>
        Every component is built and reviewed here, one story per state, before it is used in the
        app. Stories live next to their component as{" "}
        <code className={styles.code}>*.stories.tsx</code> under{" "}
        <code className={styles.code}>packages/</code>.
      </p>
      <p className={styles.body}>
        Use the toolbar to switch theme and viewport.{" "}
        <code className={styles.code}>pnpm test:stories</code> runs every story as a browser test
        with an accessibility check and a screenshot comparison.
      </p>
    </main>
  );
}

const meta = {
  title: "Workshop/Welcome",
  component: Welcome,
  tags: ["snapshot"],
} satisfies Meta<typeof Welcome>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
