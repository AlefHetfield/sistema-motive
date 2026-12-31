import { downloadContractDocx } from '../../services/api';

/** Baixa o Word de um contrato gerado. */
export default async function downloadContract(id) {
  const { blob, fileName } = await downloadContractDocx(id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
