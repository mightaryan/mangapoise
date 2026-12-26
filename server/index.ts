import { app } from './app.ts';
import { crawler } from './crawler.ts';

const PORT = Number(process.env.PORT || 4173);

app.listen(PORT, () => {
  console.log(`MangaPoise API + Autopilot Crawler running on http://localhost:${PORT}`);
  crawler.startAutopilot();
});
