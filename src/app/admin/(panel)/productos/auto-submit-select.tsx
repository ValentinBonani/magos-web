"use client";

// <select> que envía su formulario (GET) apenas se cambia. Sin JavaScript se usa el
// botón del formulario.
export function AutoSubmitSelect(props: React.ComponentProps<"select">) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
