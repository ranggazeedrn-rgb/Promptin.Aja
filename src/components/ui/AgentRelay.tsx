import { Sparkles } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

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
  const baseId = useId();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [activeId, setActiveId] = useState<string>(defaultNodeId || nodes[0]?.id || '');
  const activeNode = nodes.find((n) => n.id === activeId) ?? nodes[0] ?? null;

  const getTabId = (nodeId: string) => `${baseId}-tab-${nodeId}`;
  const getPanelId = (nodeId: string) => `${baseId}-panel-${nodeId}`;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (nodes.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % nodes.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + nodes.length) % nodes.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = nodes.length - 1;
    }

    if (nextIndex === null) return;
    const nextNode = nodes[nextIndex];
    if (!nextNode) return;

    event.preventDefault();
    setActiveId(nextNode.id);
    tabRefs.current[nextNode.id]?.focus();
  };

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
            aria-hidden="true"
            focusable="false"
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
          {nodes.map((node, index) => {
            const selected = node.id === activeNode?.id;
            return (
              <button
                key={node.id}
                ref={(el) => {
                  tabRefs.current[node.id] = el;
                }}
                id={getTabId(node.id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={getPanelId(node.id)}
                tabIndex={selected ? 0 : -1}
                className={`agent-relay__node${selected ? ' is-active' : ''}`}
                onClick={() => setActiveId(node.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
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
        <div
          key={activeNode.id}
          id={getPanelId(activeNode.id)}
          className="agent-relay__detail tab-panel-enter"
          role="tabpanel"
          aria-labelledby={getTabId(activeNode.id)}
          tabIndex={0}
        >
          <span className="mono agent-relay__detail-tag">
            {hubLabel} → {activeNode.label}
          </span>
          <p>{activeNode.detail}</p>
        </div>
      ) : null}
    </div>
  );
}
