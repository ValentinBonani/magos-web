// Código de las gift cards: se guarda sin guiones y se muestra "ABCD-EFGH-JKMN".

// Lo que escribió la persona -> como está guardado: sin espacios ni guiones, y con las
// letras que no se usan llevadas al número con que se confunden.
export function normalizeGiftCardCode(input: string) {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

export function formatGiftCardCode(code: string) {
  return code.match(/.{1,4}/g)?.join("-") ?? "";
}
