// Conta das notas (sem áudio), usada pelo motor e pelas telas: número da nota MIDI (69 = Lá de 440 Hz) para Hz.
const m2f=m=>440*Math.pow(2,(m-69)/12);

export { m2f };
