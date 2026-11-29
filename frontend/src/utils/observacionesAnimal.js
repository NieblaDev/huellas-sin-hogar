export function observacionesAnimal(nota) {
  const texto = (nota || '')
    .replace(/^\[Ingreso por (Rescate|Abandono|Decomiso)\]\s*/i, '')
    .replace(/[^\S\r\n]*\[Trasladado a .*? \((?:HOGAR_TEMPORAL|PROTECTORA_ALIADA)\)\]/g, '')
    .trim();
  return /^Sin antecedentes (clínicos|médicos) registrados al ingreso\.?$/i.test(texto) ? '' : texto;
}
