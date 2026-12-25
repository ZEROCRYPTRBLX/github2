export function maskSecretsInText(text: string, secretValues: string[]): string {
  let output = text;

  // Mask any currently decrypted secret value (length >= 3 to avoid over-masking tiny strings)
  for (const val of secretValues) {
    if (val && val.length >= 3) {
      output = output.split(val).join('***');
    }
  }

  // Defensive pattern masking even when vault is locked
  output = output.replace(/tskey-[a-zA-Z0-9_-]{8,}/g, 'tskey-***');
  output = output.replace(/cpr_[a-zA-Z0-9]{10,}/g, 'cpr_***');

  return output;
}
