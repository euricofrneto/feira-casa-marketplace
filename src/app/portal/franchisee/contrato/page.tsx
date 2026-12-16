import ContractSignPage from '@/components/portal/ContractSignPage';

export default function FranchiseeContratoPage() {
  return (
    <ContractSignPage
      contractType="franchisee"
      redirectAfterSign="/portal/franchisee"
      theme={{
        primary: 'blue',
        primaryHex: '#1e40af',
        primaryBg: 'bg-blue-100',
        primaryText: 'text-blue-700',
        primaryBtn: 'bg-blue-700 hover:bg-blue-800',
        primaryBorder: 'border-blue-200',
      }}
    />
  );
}
