import ContractSignPage from '@/components/portal/ContractSignPage';

export default function ChefContratoPage() {
  return (
    <ContractSignPage
      contractType="chef"
      redirectAfterSign="/portal/chef"
      theme={{
        primary: 'orange',
        primaryHex: '#c2410c',
        primaryBg: 'bg-orange-100',
        primaryText: 'text-orange-700',
        primaryBtn: 'bg-orange-600 hover:bg-orange-700',
        primaryBorder: 'border-orange-200',
      }}
    />
  );
}
