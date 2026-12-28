import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';

type OperationRowProps = {
  operation: Operation;
  checked: boolean;
  disabled: boolean;
  onToggle: (operation: Operation) => void;
};

export function OperationRow({ operation, checked, disabled, onToggle }: OperationRowProps) {
  const { method, path, operationId, summary } = operation;

  return (
    <li className="openapi-slicer-operation">
      <label>
        <input
          aria-describedby={disabled ? 'openapi-slicer-limit' : undefined}
          checked={checked}
          disabled={disabled}
          onChange={() => onToggle(operation)}
          type="checkbox"
        />
        <span className="openapi-slicer-method">{method.toUpperCase()}</span>
        <span className="openapi-slicer-path">{path}</span>
        {(operationId || summary) && (
          <span className="openapi-slicer-about">
            {[operationId, summary].filter(Boolean).join(' · ')}
          </span>
        )}
      </label>
    </li>
  );
}
