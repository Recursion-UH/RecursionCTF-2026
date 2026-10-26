import JobForm from "./job-form";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <main className="shell">
      <section className="desk" aria-labelledby="page-title">
        <header className="desk-heading">
          <h1 id="page-title">Create a preview</h1>
        </header>
        <JobForm />
      </section>
    </main>
  );
}
