import { Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';

export interface AgentRelayNode {
  id: string;
  label: string;
  subtitle?: string;
  detail: string;
  icon?: ReactNode;
}

export interface AgentRelayProps {
  hubLabel?: string;
  hubSubtitle?: string;
  nodes: ReadonlyArray<AgentRelayNode>;
  defaultNodeId?: string;
  className?: string;
  ariaLabel?: string;
}

export function AgentRelay({
  hubLabel = 'Promptin.Aja',
  hubSubtitle = 'Blueprint Hub',
  nodes,
  defaultNodeId,
  className = '',
  ariaLabel = 'Diagram routing agent interaktif'
}: AgentRelayProps) {
  const [activeId, setActiveId] = useState<string>(defaultNodeId || nodes[0]?.id || '');
  const activeNode = nodes.find((n) => n.id === activeId) ?? nodes[0] ?? null;

  return (
    <div
      className={`agent-relay${className ? ` ${className}` : ''}`}
      role="region"
      aria-label={ariaLabel}
    >
      <div className="agent-relay__stage">
        {/* Center Hub */}
        <div className="agent-relay__hub">
          <span className="agent-relay__hub-icon" aria-hidden="true">
            <Sparkles size={15} />
          </span>
          <div className="agent-relay__hub-copy">
            <strong>{hubLabel}</strong>
            <span>{hubSubtitle}</span>
          </div>
        </div>

        {/* Visual Animated Pulse Connector (desktop horizontal / mobile vertical) */}
        <div className="agent-relay__connector" aria-hidden="true">
          <svg
            className="agent-relay__svg"
            viewBox="0 0 120 24"
            preserveAspectRatio="none"
          >
            <line
              x1="0"
              y1="12"
              x2="120"
              y2="12"
              className="agent-relay__track"
            />
            <line
              key={activeId}
              x1="0"
              y1="12"
              x2="120"
              y2="12"
              className="agent-relay__pulse"
            />
          </svg>
        </div>

        {/* Specialist Target Nodes */}
        <div className="agent-relay__nodes" role="tablist" aria-label="Pilih target routing">
          {nodes.map((node) => {
            const selected = node.id === activeNode?.id;
            return (
              <button
                key={node.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`agent-relay__node${selected ? ' is-active' : ''}`}
                onClick={() => setActiveId(node.id)}
              >
                {node.icon ? (
                  <span className="agent-relay__node-icon" aria-hidden="true">
                    {node.icon}
                  </span>
                ) : (
                  <span className="agent-relay__node-dot" aria-hidden="true" />
                )}
                <span className="agent-relay__node-text">
                  <strong>{node.label}</strong>
                  {node.subtitle ? <small>{node.subtitle}</small> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeNode ? (
        <div key={activeNode.id} className="agent-relay__detail tab-panel-enter" role="tabpanel">
          <span className="mono agent-relay__detail-tag">
            {hubLabel} → {activeNode.label}
          </span>
          <p>{activeNode.detail}</p>
        </div>
      ) : null}
    </div>
  );
}
