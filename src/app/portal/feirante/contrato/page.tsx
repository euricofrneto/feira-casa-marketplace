import ContractSignPage from '@/components/portal/ContractSignPage';

export default function FeiranteContratoPage() {
  return (
    <ContractSignPage
      contractType="feirante"
      redirectAfterSign="/portal/feirante"
      theme={{
        primary: 'green',
        primaryHex: '#0e6b17',
        primaryBg: 'bg-green-100',
        primaryText: 'text-green-700',
        primaryBtn: 'bg-green-600 hover:bg-green-700',
        primaryBorder: 'border-green-200',
      }}
    />
  );
}
