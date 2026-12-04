import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Text} from '@astryxdesign/core/Text';

export default function BusinessLoadState({loading, error, onRetry, onBack}) {
  if (loading) return <div className="page"><Text color="secondary">Loading business information...</Text></div>;
  return <div className="page narrow"><VStack gap={3}>
    <Banner status="error" title="Unable to load this business" />
    <Text color="secondary">{error || 'Please try again, or go back to your dashboard.'}</Text>
    <HStack gap={2} wrap="wrap">
      <Button label="Retry" variant="primary" isDisabled={loading} onClick={onRetry} />
      <Button label="Back to dashboard" variant="secondary" onClick={onBack} />
    </HStack>
  </VStack></div>;
}
