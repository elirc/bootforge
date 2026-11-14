/** The whole app. `client` comes from createClient() in src/api.js; never call fetch here directly. */
export function App({ client }) {
  return (
    <main>
      <h1>Tasks</h1>
      <p>Nothing here yet: step 1 loads your tasks from task-api.</p>
    </main>
  );
}
