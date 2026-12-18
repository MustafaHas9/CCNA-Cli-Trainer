// src/content/days/day66.js - Day 66 pack: automation, programmability and SDN quizzes. [P4-28]
CT.define('content/days/day66', [], function () {
  'use strict';

  function q(slug, title, difficulty, tags, blueprint, question, choices, answer, explanation, hint) {
    // rotate the choices by a fixed amount per question so the right answer is not always in the same place
    var shift = (slug.length + title.length) % choices.length;
    choices = choices.slice(shift).concat(choices.slice(0, shift));
    answer = (answer - shift + choices.length) % choices.length;
    return {
      id: 'd66-qiz-' + slug, version: 1, type: 'quiz', day: 66, title: title, difficulty: difficulty, tags: ['quiz'].concat(tags), blueprint: [blueprint],
      lab: { preset: 'r1-only' }, task: question, choices: choices, answer: answer, hints: [hint], explanation: explanation,
      checks: [{ rule: 'quiz.answer', choice: answer }]
    };
  }

  var CHALLENGES = [
    q('plane-data', 'The data plane', 1, ['planes'], 'v1.1:6.1', 'Which plane is responsible for forwarding user traffic, for example a router sending a packet out an interface?',
      ['Control plane', 'Data plane', 'Management plane', 'Application plane'], 1,
      'The data (forwarding) plane moves packets using the forwarding table. The control plane builds that table (routing protocols, STP, ARP). The management plane covers SSH, SNMP and configuration.', 'Also called the forwarding plane.'),
    q('plane-control', 'The control plane', 1, ['planes'], 'v1.1:6.1', 'OSPF neighbor adjacencies and the routing table belong to which plane?',
      ['Data plane', 'Control plane', 'Management plane', 'Physical plane'], 1,
      'Routing protocols, spanning tree and ARP are control plane functions: they decide where traffic should go.', 'It decides, it does not forward.'),
    q('plane-mgmt', 'The management plane', 1, ['planes'], 'v1.1:6.1', 'Which of these runs in the management plane?',
      ['OSPF hello packets', 'SSH and SNMP access to the device', 'Frame forwarding in the ASIC', 'MAC learning'], 1,
      'Management traffic to the device itself (SSH, Telnet, SNMP, syslog, NTP) is management plane.', 'Think of how an admin reaches the device.'),
    q('sdn-controller', 'SDN controller', 2, ['sdn'], 'v1.1:6.2', 'What is the main idea of a software-defined network?',
      ['Every device makes its own forwarding decision', 'The control plane is centralized in a controller', 'All traffic is sent to the cloud', 'Switches stop using MAC addresses'], 1,
      'SDN separates the control plane from the data plane: a controller holds the network-wide logic and programs the forwarding devices.', 'One brain, many forwarders.'),
    q('sdn-northbound', 'Northbound API', 2, ['sdn', 'api'], 'v1.1:6.2', 'Which API connects an SDN controller to the applications and the administrator?',
      ['Southbound API', 'Northbound API', 'Eastbound API', 'Westbound API'], 1,
      'The northbound API (usually REST) faces applications and operators; the southbound API (OpenFlow, NETCONF, CLI/SNMP) faces the network devices.', 'Applications sit above the controller.'),
    q('sdn-southbound', 'Southbound protocols', 2, ['sdn', 'api'], 'v1.1:6.2', 'Which of these is typically used as a southbound protocol?',
      ['REST over HTTPS to an app', 'OpenFlow or NETCONF to a device', 'A web browser', 'JSON'], 1,
      'Southbound APIs talk to the devices: OpenFlow, NETCONF, RESTCONF, SNMP or SSH/CLI. REST is the usual northbound style.', 'It points down to the switches.'),
    q('dnac', 'Cisco DNA Center', 2, ['sdn', 'dnac'], 'v1.1:6.2', 'What is Cisco DNA Center?',
      ['A cloud-only firewall', 'A controller and management platform for campus networks with intent-based networking', 'A routing protocol', 'A wireless standard'], 1,
      'DNA Center is the controller for Cisco SD-Access and campus automation, assurance and policy. It exposes a northbound REST API.', 'Controller for Cisco campus networks.'),
    q('underlay', 'Underlay and overlay', 3, ['fabric'], 'v1.1:6.2', 'In a fabric such as SD-Access, what is the underlay?',
      ['The virtual tunnels carrying user traffic', 'The physical IP network that provides reachability between fabric nodes', 'The management VLAN', 'The wireless controller'], 1,
      'The underlay is the physical/IP transport (switches, links, routing). The overlay (VXLAN tunnels in SD-Access) is built on top of it.', 'The foundation under the tunnels.'),
    q('vxlan', 'VXLAN', 3, ['fabric'], 'v1.1:6.2', 'What does VXLAN do?',
      ['Encrypts traffic at layer 2', 'Encapsulates layer 2 frames in UDP so VLAN segments can extend across a layer 3 network', 'Replaces spanning tree', 'Provides DHCP relay'], 1,
      'VXLAN wraps Ethernet frames in UDP/IP with a 24-bit VNI, allowing about 16 million segments over a routed underlay.', 'MAC-in-UDP.'),
    q('rest-crud', 'HTTP verbs and CRUD', 1, ['rest'], 'v1.1:6.5', 'Which HTTP method normally creates a new resource?',
      ['GET', 'POST', 'DELETE', 'HEAD'], 1,
      'POST = create, GET = read, PUT/PATCH = update (replace/modify), DELETE = delete.', 'Create is the C of CRUD.'),
    q('rest-get', 'Reading data', 1, ['rest'], 'v1.1:6.5', 'Which HTTP method retrieves information without changing it?',
      ['PUT', 'POST', 'PATCH', 'GET'], 3, 'GET is read-only (safe) and maps to the Read operation.', 'The R of CRUD.'),
    q('rest-put', 'PUT versus PATCH', 3, ['rest'], 'v1.1:6.5', 'What is the difference between PUT and PATCH?',
      ['PUT deletes, PATCH creates', 'PUT replaces the whole resource, PATCH changes part of it', 'PUT reads, PATCH writes', 'There is none'], 1,
      'PUT sends a complete replacement of the resource while PATCH sends only the fields that change.', 'Whole versus part.'),
    q('rest-200', 'Status code 200', 1, ['rest'], 'v1.1:6.5', 'What does HTTP status 200 mean?',
      ['Created', 'OK - the request succeeded', 'Not found', 'Unauthorized'], 1, '200 OK, 201 Created, 204 No Content, 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 500 Internal Server Error.', 'The good one.'),
    q('rest-404', 'Status code 404', 1, ['rest'], 'v1.1:6.5', 'An API call returns 404. What happened?',
      ['The server failed internally', 'The credentials are wrong', 'The requested resource was not found', 'The request was successful'], 2, '404 means the URI does not point to an existing resource. 401 is bad credentials and 500 is a server error.', 'Client asked for something missing.'),
    q('rest-401', 'Status code 401', 2, ['rest'], 'v1.1:6.5', 'Which class of status code means the client sent a bad request (such as 400, 401 or 404)?',
      ['2xx', '3xx', '4xx', '5xx'], 2, '2xx success, 3xx redirection, 4xx client error, 5xx server error.', 'The client is at fault.'),
    q('rest-stateless', 'REST principles', 2, ['rest'], 'v1.1:6.5', 'Which statement about REST is true?',
      ['It keeps a session on the server between requests', 'It is stateless: each request carries everything the server needs', 'It only works with XML', 'It requires a dedicated TCP port 830'], 1,
      'REST APIs are stateless client/server interfaces over HTTP. They commonly use JSON, and any port can be used (HTTPS 443 is typical).', 'Nothing is remembered between calls.'),
    q('json-type', 'Reading JSON', 2, ['json'], 'v1.1:6.6', 'In the JSON {"interface": "Gi0/0", "vlans": [10, 20], "up": true}, what is the value of "vlans"?',
      ['An object', 'An array', 'A string', 'A key'], 1, 'Square brackets define an array; curly braces define an object of key/value pairs.', 'Square brackets.'),
    q('json-syntax', 'JSON syntax', 2, ['json'], 'v1.1:6.6', 'Which statement about JSON syntax is correct?',
      ['Keys are in single quotes', 'Comments start with #', 'Keys are strings in double quotes', 'Indentation defines nesting'], 2, 'JSON keys must be double-quoted strings; nesting is defined by braces and brackets, not indentation (that is YAML), and comments are not allowed.', 'Indentation is YAML.'),
    q('formats', 'Data formats', 2, ['json'], 'v1.1:6.6', 'Which data format uses indentation and dashes for lists and is common in Ansible playbooks?',
      ['XML', 'JSON', 'YAML', 'CSV'], 2, 'YAML uses indentation for structure and "- " for list items. NETCONF uses XML; REST APIs usually use JSON.', 'Playbooks.'),
    q('yang', 'YANG', 3, ['netconf'], 'v1.1:6.7', 'What is YANG?',
      ['A transport protocol', 'A data modeling language that describes configuration and state data', 'A scripting language', 'A routing protocol'], 1,
      'YANG models describe the structure of device data. NETCONF and RESTCONF carry data defined by YANG models.', 'It models data, it does not move it.'),
    q('netconf', 'NETCONF', 3, ['netconf'], 'v1.1:6.7', 'Which statement about NETCONF is true?',
      ['It uses XML over SSH (port 830)', 'It uses JSON over HTTP only', 'It is a layer 2 protocol', 'It replaces DHCP'], 0,
      'NETCONF exchanges XML-encoded RPCs over SSH, port 830 by default. RESTCONF provides the same YANG-modeled data over HTTPS using JSON or XML.', 'XML and SSH.'),
    q('ansible', 'Ansible', 2, ['config-mgmt'], 'v1.1:6.4', 'Which statement describes Ansible?',
      ['It requires an agent on every device and uses a pull model', 'It is agentless, uses SSH and YAML playbooks and pushes configuration', 'It is a Cisco-only tool', 'It uses Ruby manifests'], 1,
      'Ansible is agentless (SSH/NETCONF), push-based and uses YAML playbooks and an inventory file.', 'No agent needed.'),
    q('puppet', 'Puppet and Chef', 3, ['config-mgmt'], 'v1.1:6.4', 'Which tools normally use an agent and a pull model with a master server?',
      ['Ansible only', 'Puppet and Chef', 'Python scripts', 'Terraform only'], 1,
      'Puppet (manifests) and Chef (recipes/cookbooks) use agents that pull configuration from a master. Ansible is agentless and pushes.', 'Agent-based tools.'),
    q('terraform', 'Infrastructure as code', 3, ['config-mgmt'], 'v1.1:6.4', 'What is Terraform mainly used for?',
      ['Packet capture', 'Declaring and provisioning infrastructure as code', 'Wireless surveys', 'Spanning tree tuning'], 1,
      'Terraform describes desired infrastructure in declarative files and creates or updates it through provider APIs.', 'Provisioning from code.'),
    q('drift', 'Configuration drift', 2, ['config-mgmt'], 'v1.1:6.3', 'What problem do configuration management tools help to prevent?',
      ['Faster links', 'Configuration drift between devices and their intended state', 'Spanning tree loops', 'IP address exhaustion'], 1,
      'Automation applies a single source of truth repeatedly, removing manual differences (drift) and human error.', 'Devices slowly diverge.'),
    q('auto-benefit', 'Why automate', 1, ['automation'], 'v1.1:6.3', 'Which is a benefit of network automation compared with manual CLI changes?',
      ['More typing errors', 'Consistent, repeatable changes at scale', 'Longer maintenance windows', 'Less visibility'], 1, 'Automation reduces human error, speeds up deployment and makes changes consistent.', 'Repeatable.'),
    q('intent', 'Intent-based networking', 2, ['automation'], 'v1.1:6.3', 'What is the goal of intent-based networking?',
      ['The administrator configures each device by hand', 'The operator states the desired outcome and the system translates and verifies it', 'Devices ignore policy', 'Only wireless is automated'], 1,
      'IBN translates business intent into policy, configures the devices and continuously verifies the result (assurance).', 'State the outcome, not the commands.'),
    q('ai-ops', 'AI and ML in operations', 2, ['automation'], 'v1.1:6.3', 'How do predictive AI/ML tools in networking help operations?',
      ['They replace all cabling', 'They analyze telemetry to find anomalies and predict problems', 'They disable logging', 'They assign IP addresses by themselves'], 1,
      'Machine learning on telemetry can baseline normal behaviour, spot anomalies and forecast failures; generative AI can help summarise and draft changes but needs review.', 'Learn from telemetry.'),
    q('telemetry', 'Streaming telemetry', 3, ['automation'], 'v1.1:6.1', 'How does model-driven streaming telemetry differ from SNMP polling?',
      ['It is slower', 'The device pushes data continuously to a collector', 'It is limited to wireless', 'It cannot use YANG'], 1,
      'Streaming telemetry pushes subscribed YANG-modeled data at an interval or on change, instead of the collector polling with SNMP.', 'Push versus poll.'),
    q('cisco-apis', 'Cisco programmability', 3, ['api'], 'v1.1:6.7', 'Which interface lets a script on an IOS XE device run Python locally?',
      ['A guest shell', 'NTP', 'CDP', 'HSRP'], 0, 'IOS XE includes an on-box guest shell and an EEM/Python scripting environment alongside NETCONF/RESTCONF interfaces.', 'A container on the switch.')
  ];

  return { day: 66, title: 'Automation and SDN quizzes', challenges: CHALLENGES };
});